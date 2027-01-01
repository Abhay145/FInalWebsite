const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin.js');
const Student = require('../models/Student.js');
const Professor = require('../models/Professor.js');
const Subject = require('../models/Subject');
const mongoose = require('mongoose');
const fs = require('fs');
const XLSX = require('xlsx');

// Make sure you have bcryptjs installed
const assignmentLockSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  version: { type: Number, default: 0 }
});

const AssignmentLock =
  mongoose.models.AssignmentLock ||
  mongoose.model('AssignmentLock', assignmentLockSchema);

const LOCK_KEY = 'elective_assignment';
exports.registerAdmin = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Check if the admin already exists
    const existingAdmin = await Admin.findOne({ email });
    if (existingAdmin) {
      return res.status(400).json({ message: 'Admin already exists' });
    }

    // Hash the password before saving
    //const hashedPassword = await bcrypt.hash(password, 10);

    // Create new admin
    const newAdmin = new Admin({
      name,
      email: email.toLowerCase(), // Lowercase to avoid case-sensitivity issues
      password: password,
    });


    await newAdmin.save();

    res.status(201).json({ message: 'Admin registered successfully' });
  } catch (error) {
    console.error('Error during admin registration:', error); // Log the error for debugging
    res.status(500).json({ message: 'Something went wrong' });
  }
};


exports.checkAdminRole = async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Missing or invalid Authorization header' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied. Admins only.' });
    }

    return res.status(200).json({
      message: 'Access granted. User is an admin.',
      role: decoded.role,
      userId: decoded.id,
    });

  } catch (error) {
    console.error('Role verification failed:', error.message);
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};


exports.loginAdmin = async (req, res) => {
  try {
console.log("LOGIN ADMIN FUNCTION HIT");
    const { email, password } = req.body;
    console.log("password:"+password);
    if(!password){
      return res.status(400).json({ message: 'password missing' });
    }
    if(!email){
      return res.status(400).json({ message: 'email missing' });
    }

    const admin = await Admin.findOne({ email: email.toLowerCase() });
    console.log("ADMIN FOUND:", !!admin);// Make email lowercase to match registration
    if (!admin) {
      return res.status(404).json({ message: 'Admin not found' });
    }
    console.log(admin);
    const isPasswordCorrect = await admin.comparePassword(password);
    console.log(isPasswordCorrect);
    console.log( bcrypt.compareSync(password, admin.password));
   
    if (!isPasswordCorrect) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

   
    const token = jwt.sign({ id: admin._id, role: 'admin' }, process.env.JWT_SECRET);

    res.status(200).json({ token });
  } catch (error) {
    console.error('Error during admin login:', error); 
    res.status(500).json({ message: 'Something went wrong' });
  }
};
exports.getAllStudents = async (req, res) => {
  try {
    const students = await Student.find().select('-password');
    res.status(200).json(students);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong' });
  }
};

exports.getAllProfessors = async (req, res) => {
  try {
    const professors = await Professor.find().select('-password');
    res.status(200).json(professors);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong' });
  }
};

exports.getstudents = async (req, res) => {
  const { studentIds } = req.body; // Extract the array of student IDs
  try {
    
    // Use Mongoose `find` to fetch students with IDs in the array
    const students = await Student.find({ _id: { $in: studentIds } });
    res.json(students); // Send the matching students back to the frontend
  } catch (error) {
    console.error('Error fetching students:', error);
    res.status(500).send('Error fetching students');
  }
};





  
exports.assignBasedOnChoices = async (req, res) => {
  let session;
  let stage = 'Initialization';

  const startTime = Date.now();
  const requestId = require('node:crypto').randomUUID();

  const log = (message, data = {}) => {
    console.log(
      JSON.stringify({
        controller: 'ASSIGN_ELECTIVES',
        requestId,
        stage,
        message,
        elapsedMs: Date.now() - startTime,
        ...data
      })
    );
  };

  try {
    /* ===========================
       1️⃣ Check MongoDB Connection
    =========================== */

    stage = '01 - MongoDB Connection';

    log('Assignment request received', {
      mongoReadyState: mongoose.connection.readyState,
      mongooseVersion: mongoose.version,
      nodeVersion: process.version,
      semester: 7
    });

    /* ===========================
       2️⃣ Initialize Lock Document
    =========================== */

    stage = '02 - Initialize Lock';

    log('Initializing assignment lock');

    const lockResult = await AssignmentLock.updateOne(
      { _id: LOCK_KEY },
      { $setOnInsert: { version: 0 } },
      { upsert: true }
    );

    log('Lock initialized successfully', {
      matchedCount: lockResult.matchedCount,
      upsertedCount: lockResult.upsertedCount
    });

    /* ===========================
       3️⃣ Start MongoDB Transaction
    =========================== */

    stage = '03 - Start Transaction';

    log('Creating MongoDB session');

    session = await mongoose.startSession();

    log('Session created successfully');

    session.startTransaction({
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
      readPreference: 'primary'
    });

    log('Transaction started', {
      inTransaction: session.inTransaction()
    });

    /* ===========================
       4️⃣ Acquire MongoDB Lock
    =========================== */

    stage = '04 - Acquire Lock';

    log('Acquiring assignment lock');

    const lock = await AssignmentLock.findOneAndUpdate(
      { _id: LOCK_KEY },
      { $inc: { version: 1 } },
      { session, new: true }
    );

    if (!lock) {
      throw new Error('Failed to acquire assignment lock');
    }

    log('Lock acquired successfully', {
      lockVersion: lock.version
    });

    /* ===========================
       5️⃣ Load Subjects
    =========================== */

    stage = '05 - Fetch Subjects';

    log('Fetching subjects');

    const subjects = await Subject.find({})
      .select('_id seats')
      .session(session)
      .lean();

    log('Subjects fetched successfully', {
      subjectCount: subjects.length,
      totalSeats: subjects.reduce(
        (sum, sub) => sum + (Number(sub.seats) || 0),
        0
      ),
      invalidSeatCounts: subjects.filter(
        sub => !Number.isInteger(sub.seats) || sub.seats < 0
      ).length
    });

    /* ===========================
       6️⃣ Load Students With CG
    =========================== */

    stage = '06 - Fetch Students With CG';

    log('Fetching students with CG > 0');

    const studentsWithCG = await Student.find({
      sem: 6,
      CG: { $gt: 0 },
      'choices.0': { $exists: true },
      subjects: null
    })
      .select('_id choices')
      .sort({ CG: -1, Time: 1, _id: 1 })
      .session(session)
      .lean();

    log('Students with CG fetched successfully', {
      count: studentsWithCG.length
    });

    /* ===========================
       7️⃣ Load Students With Zero CG
    =========================== */

    stage = '07 - Fetch Students With Zero CG';

    log('Fetching students with CG = 0');

    const studentsWithZeroCG = await Student.find({
      sem: 6,
      CG: 0,
      'choices.0': { $exists: true },
      subjects: null
    })
      .select('_id choices')
      .sort({ cgpa_avg: -1, Time: 1, _id: 1 })
      .session(session)
      .lean();

    const totalStudents =
      studentsWithCG.length + studentsWithZeroCG.length;

    log('Students with zero CG fetched successfully', {
      count: studentsWithZeroCG.length,
      totalStudents
    });

    /* ===========================
       8️⃣ Build Seat Map
    =========================== */

    stage = '08 - Build Seat Map';

    log('Building seat map');

    const seatMap = new Map();

    for (const sub of subjects) {
      seatMap.set(sub._id.toString(), sub.seats);
    }

    log('Seat map created successfully', {
      mapSize: seatMap.size
    });

    /* ===========================
       9️⃣ Deterministic Assignment
    =========================== */

    stage = '09 - Assignment Algorithm';

    const assignments = [];
    const subjectAllocations = new Map();

    let invalidChoices = 0;
    let unassignedStudents = 0;

    const assign = (students) => {
      for (const student of students) {

        let assigned = false;

        for (const elective of student.choices) {

          if (!elective) {
            invalidChoices++;
            continue;
          }

          const subjectId = elective.toString();

          // Skip subjects that no longer exist
          if (!seatMap.has(subjectId)) {
            invalidChoices++;
            continue;
          }

          const remaining = seatMap.get(subjectId);

          if (remaining > 0) {

            // Reduce seat count in RAM
            seatMap.set(subjectId, remaining - 1);

            // Store student assignment
            assignments.push({
              studentId: student._id,
              subjectId: elective
            });

            // Group students by subject
            if (!subjectAllocations.has(subjectId)) {
              subjectAllocations.set(subjectId, {
                subjectId: elective,
                students: []
              });
            }

            subjectAllocations
              .get(subjectId)
              .students
              .push(student._id);

            assigned = true;

            // Only one subject per student
            break;
          }
        }

        if (!assigned) {
          unassignedStudents++;
        }
      }
    };

    // Round 1: CG > 0

    log('Starting Round 1');

    assign(studentsWithCG);

    const roundOneCount = assignments.length;

    log('Round 1 completed', {
      assigned: roundOneCount
    });

    // Round 2: CG == 0

    log('Starting Round 2');

    assign(studentsWithZeroCG);

    const roundTwoCount = assignments.length - roundOneCount;

    log('Round 2 completed', {
      assigned: roundTwoCount
    });

    log('Assignment algorithm completed', {
      totalStudents,
      totalAssigned: assignments.length,
      unassignedStudents,
      invalidChoices,
      subjectsAllocated: subjectAllocations.size
    });

    /* ===========================
       🔟 Update Subjects Atomically
    =========================== */

    if (assignments.length > 0) {

      stage = '10 - Subject BulkWrite';

      log('Preparing subject bulk updates');

      const subjectUpdates = [];

      for (const allocation of subjectAllocations.values()) {

        const count = allocation.students.length;

        subjectUpdates.push({
          updateOne: {
            filter: {
              _id: allocation.subjectId,
              seats: { $gte: count },
              students: { $nin: allocation.students }
            },
            update: {
              $push: {
                students: {
                  $each: allocation.students
                }
              },
              $inc: {
                seats: -count
              }
            }
          }
        });
      }

      log('Executing subject bulkWrite', {
        operations: subjectUpdates.length
      });

      const subjectResult = await Subject.bulkWrite(
        subjectUpdates,
        { session }
      );

      log('Subject bulkWrite completed', {
        expected: subjectUpdates.length,
        matchedCount: subjectResult.matchedCount,
        modifiedCount: subjectResult.modifiedCount
      });

      // Rollback if any subject failed to update
      if (subjectResult.matchedCount !== subjectUpdates.length) {
        throw new Error(
          `Subject allocation conflict. Expected ${
            subjectUpdates.length
          }, matched ${subjectResult.matchedCount}`
        );
      }

      /* ===========================
         1️⃣1️⃣ Update Students Atomically
      =========================== */

      stage = '11 - Student BulkWrite';

      log('Preparing student bulk updates');

      const studentUpdates = assignments.map(a => ({
        updateOne: {
          filter: {
            _id: a.studentId,
            subjects: null
          },
          update: {
            $set: {
              subjects: a.subjectId
            }
          }
        }
      }));

      log('Executing student bulkWrite', {
        operations: studentUpdates.length
      });

      const studentResult = await Student.bulkWrite(
        studentUpdates,
        { session }
      );

      log('Student bulkWrite completed', {
        expected: assignments.length,
        matchedCount: studentResult.matchedCount,
        modifiedCount: studentResult.modifiedCount
      });

      // Rollback if any student failed to update
      if (studentResult.matchedCount !== assignments.length) {
        throw new Error(
          `Student allocation conflict. Expected ${
            assignments.length
          }, matched ${studentResult.matchedCount}`
        );
      }

    } else {
      log('No eligible assignments found');
    }

    /* ===========================
       1️⃣2️⃣ Commit Transaction
    =========================== */

    stage = '12 - Commit Transaction';

    log('Committing transaction');

    await session.commitTransaction();

    log('TRANSACTION COMMITTED SUCCESSFULLY', {
      totalStudents,
      totalAssigned: assignments.length,
      totalUnassigned: unassignedStudents,
      roundOneCount,
      roundTwoCount,
      executionTimeMs: Date.now() - startTime
    });

    return res.status(200).json({
      message: 'Electives assigned successfully',
      requestId,
      totalStudents,
      totalAssigned: assignments.length,
      totalUnassigned: unassignedStudents,
      assignedWithCG: roundOneCount,
      assignedWithZeroCG: roundTwoCount,
      subjectsUpdated: subjectAllocations.size,
      invalidChoices,
      executionTimeMs: Date.now() - startTime
    });

  } catch (err) {

    /* ===========================
       Detailed Vercel Error Logs
    =========================== */

    console.error(
      JSON.stringify({
        controller: 'ASSIGN_ELECTIVES',
        status: 'FAILED',
        requestId,
        failedStage: stage,
        errorName: err.name,
        errorMessage: err.message,
        errorCode: err.code,
        codeName: err.codeName,
        errorLabels: err.errorLabels,
        stack: err.stack?.split('\n').slice(0, 8),
        mongoReadyState: mongoose.connection.readyState,
        transactionActive: session?.inTransaction(),
        elapsedMs: Date.now() - startTime
      })
    );

    /* ===========================
       Rollback Transaction
    =========================== */

    if (session && session.inTransaction()) {
      try {
        log('Attempting transaction rollback');

        await session.abortTransaction();

        log('Transaction rolled back successfully');

      } catch (abortError) {
        console.error('ROLLBACK FAILED', {
          requestId,
          message: abortError.message
        });
      }
    }

    // Unknown commit outcome
    if (err.hasErrorLabel?.('UnknownTransactionCommitResult')) {
      return res.status(503).json({
        message: 'Commit outcome uncertain. Verify before retrying.',
        requestId,
        failedStage: stage
      });
    }

    // Concurrent execution conflict
    if (
      err.code === 112 ||
      err.code === 24 ||
      err.hasErrorLabel?.('TransientTransactionError')
    ) {
      return res.status(409).json({
        message: 'Concurrent assignment conflict. Please retry.',
        requestId,
        failedStage: stage
      });
    }

    return res.status(500).json({
      message: 'Elective assignment failed',
      requestId,
      failedStage: stage,
      errorCode: err.code
    });

  } finally {

    /* ===========================
       Close MongoDB Session
    =========================== */

    if (session) {
      try {
        await session.endSession();

        log('MongoDB session closed');

      } catch (sessionError) {
        console.error('SESSION CLEANUP FAILED', {
          requestId,
          message: sessionError.message
        });
      }
    }

    log('Request execution finished', {
      totalExecutionTimeMs: Date.now() - startTime
    });
  }
};
exports.assignFallbackElectives = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Fetch all subjects to avoid multiple round trips to the DB
    const subjects = await Subject.find({}).lean();
    const subjectMap = new Map(subjects.map(subject => [subject._id.toString(), subject]));

    // Fetch students with filled choices, sorted by CG
    const students = await Student.find({
      choices: { $exists: true, $not: { $size: 0 } }, // Filter for students with non-empty choices
      sem: 8, // Ensure the semester is 6
    })
      .sort({ CG: -1, Time: 1 }) // Sort by CG (descending) and Time (ascending)
      .populate('choices'); // Populating choices once

    const studentUpdates = [];
    const subjectUpdates = [];

    // Iterate through students and their choices
    for (const student of students) {
      for (const elective of student.choices) {
        const subject = subjectMap.get(elective._id.toString());

        if (!subject || subject.seats <= 0) {
          // If subject not found or no seats available, continue to next choice
          continue;
        }

        // Atomically decrement the seat count and assign the student to the subject
        const updatedSubject = await Subject.findOneAndUpdate(
          { _id: elective._id, seats: { $gt: 0 } }, // Ensure seats are available
          { $inc: { seats: -1 }, $push: { students: student._id } },
          { session, new: true } // new: true to get the updated subject document
        );

        if (!updatedSubject) {
          // If subject update fails (e.g., seat count was changed), move to the next choice
          continue;
        }

        // Prepare student update
        studentUpdates.push({
          updateOne: {
            filter: { _id: student._id },
            update: { $set: { subjects: elective._id } },
          },
        });

        break; // Stop after assigning one subject to this student
      }
    }

    // Perform bulk writes for students and subjects
    if (studentUpdates.length > 0) {
      await Student.bulkWrite(studentUpdates, { session });
    }

    // Commit the transaction if everything is successful
    await session.commitTransaction();
    res.status(200).json({ message: 'Electives assigned and seats updated successfully.' });
  } catch (error) {
    // If there's an error, abort the transaction
    console.error('Error assigning electives:', error);
    await session.abortTransaction();
    res.status(500).json({ message: 'Something went wrong', error: error.message });
  } finally {
    // End the session
    session.endSession();
  }
};
    
exports.getFilledCounts = async (req, res) => {
  try {
    const sem6Filled = await Student.countDocuments({
      sem: 7,
      choices: { $exists: true, $not: { $size: 0 } }
    })

    const sem6Total = await Student.countDocuments({ sem: 5 })

    const sem8Filled = await Student.countDocuments({
      sem: 8,
      choices: { $exists: true, $not: { $size: 0 } }
    })

    const sem8Total = await Student.countDocuments({ sem: 7 })

    res.json({
      sem6: {
        filled: sem6Filled,
        total: sem6Total
      },
      sem8: {
        filled: sem8Filled,
        total: sem8Total
      }
    })
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch counts" })
  }
}

exports.exportUnfilledStudents = async (req, res) => {
  try {
    const students = await Student.find({
      choices: { $eq: [] }
    })
      .select("name rollNumber dept sem CG cgpa_avg email")
      .lean()

    res.json(students)
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch students" })
  }
}
exports.uploadStudentsExcel = async (req, res) => {
  console.log("HEADERS:", req.headers)
  console.log("FILE:", req.file)

  try {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" })
    }

    // Read Excel
    const workbook = XLSX.read(req.file.buffer)
    const sheet = workbook.Sheets[workbook.SheetNames[0]]
    const rows = XLSX.utils.sheet_to_json(sheet)

    if (!rows.length) {
      return res.status(400).json({ message: "Empty Excel file" })
    }

    const requiredFields = [
      "rollNumber", "name", "branch", "dept",
      "email", "sem", "CG", "cgpa_avg", "password"
    ]

    const headers = Object.keys(rows[0])

    // 🔥 STRICT EXACT MATCH CHECK
    const isExactMatch =
      headers.length === requiredFields.length &&
      requiredFields.every(field => headers.includes(field))

    if (!isExactMatch) {
      return res.status(400).json({
        message: "Invalid Excel format",
        expected: requiredFields,
        received: headers
      })
    }
    
    // 🔥 Row validation
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]

      for (let field of requiredFields) {
        if (row[field] === undefined || row[field] === "") {
          return res.status(400).json({
            message: `Missing "${field}" at row ${i + 2}`
          })
        }
      }

      // Type checks
      if (row.sem < 1 || row.sem > 8) {
        return res.status(400).json({
          message: `Invalid semester at row ${i + 2}`
        })
      }

      if (row.CG > 10 || row.cgpa_avg > 10) {
        return res.status(400).json({
          message: `Invalid CGPA at row ${i + 2}`
        })
      }
    }

    // 🔥 CLEAR OLD DATA
    await Student.deleteMany({})

    // Clean + convert types
    const students = rows.map(row => ({
      rollNumber: String(row.rollNumber).trim(),
      name: String(row.name).trim(),
      branch: String(row.branch).trim(),
      dept: String(row.dept).trim(),
      email: String(row.email).toLowerCase().trim(),
      sem: Number(row.sem),
      CG: Number(row.CG),
      cgpa_avg: Number(row.cgpa_avg),
      password: String(row.password || "1234")
    }))

    await Student.insertMany(students)

    res.json({
      message: "Students uploaded successfully ✅",
      totalInserted: students.length
    })

  } catch (err) {
    console.error(err)
    res.status(500).json({ message: "Student Excel upload failed" })
  }
}

exports.uploadSubjectsExcel = async (req, res) => {
  try {
    console.log("FILE:", req.file)

    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" })
    }


    const workbook = XLSX.read(req.file.buffer)
    const sheet = workbook.Sheets[workbook.SheetNames[0]]
    const rows = XLSX.utils.sheet_to_json(sheet)

    if (!rows.length) {
      return res.status(400).json({ message: "Empty Excel file" })
    }


    await Subject.deleteMany({})

    const subjects = rows.map(row => ({
      name: row.name,
      code: row.code,
      sem: row.sem,
      branch: row.branch,
      defaultSeats: row.defaultSeats,
      seats: row.defaultSeats, 
      students: []              
    }))

    await Subject.insertMany(subjects)

    res.json({
      message: "Subjects uploaded successfully",
      totalInserted: subjects.length
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: "Subject Excel upload failed" })
  }
}
    







exports.clearSubjectsForAllStudents = async (req, res) => {
  try {
    // Fetch all subjects, ensuring it returns the documents with the appropriate ObjectId
    const subjects = await Subject.find().lean();

    // Prepare bulk write operations for subjects
    const subjectUpdates = subjects.map((subject) => ({
      updateOne: {
        filter: { _id: subject._id },
        update: {
          $set: {
            seats: subject.defaultSeats, // Reset seats to the default value
            students: [], // Clear students array
          },
        },
      },
    }));

    // Execute bulk write for subjects
    if (subjectUpdates.length > 0) {
      await Subject.bulkWrite(subjectUpdates);
    }

    // Update all students: clear the `subject` field and add the `Time` field with the current time
    await Student.updateMany({}, {
      $set: {
        subjects: null,
       
      },
    });

    res.status(200).json({
      message: 'Subjects cleared for all students, Time field added, and seats reset successfully.',
    });
  } catch (error) {
    console.error('Error clearing subjects and resetting seats:', error);
    res.status(500).json({ message: 'Something went wrong', error: error.message });
  }
};
