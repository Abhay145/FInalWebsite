const bcryptjs = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Student = require('../models/Student.js');
const Subject = require('../models/Subject.js');

exports.registerStudent = async (req, res) => {
  try {
    const { rollNumber, password } = req.body;
    const student = await Student.findOne({ rollNumber });

    console.log('Searching for rollNumber:', rollNumber, 'of type:', typeof rollNumber);

    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }

    if (password) {
     
      student.password = password;

      try {
        await student.save(); 
        return res.status(200).json({ message: 'Password updated successfully' });
      } catch (saveErr) {
        console.error('Error saving student:', saveErr);
        return res.status(500).json({ message: 'Error saving student' });
      }
    } else {
      const { name, email, branch, sem } = student;
      res.status(200).json({ name, email, branch, sem });
    }
  } catch (error) {
    console.error('Error handling student registration:', error);
    res.status(500).json({ message: 'Something went wrong' });
  }
};


exports.loginStudent = async (req, res) => {
  try {
    const email = req.body.email.toLowerCase();
    const { password } = req.body;

    console.log("Login attempt for email:", email);

    const student = await Student.findOne({ email });

    if (!student) {
      console.log("Student not found with email:", email);
      return res.status(404).json({ message: 'Student not found' });
    }

    console.log("Stored  password:", student.password);

    const isPasswordCorrect = await bcryptjs.compare(password, student.password);
    console.log("Password comparison result:", isPasswordCorrect);

    
    

    if (!isPasswordCorrect) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const token = jwt.sign({ id: student._id, role: 'student' }, process.env.JWT_SECRET, { expiresIn: '1h' });

    res.status(200).json({ token });
  } catch (error) {
    console.error("Error during login:", error);
    res.status(500).json({ message: 'Something went wrong' });
  }
};



// exports.loginStudent = async (req, res) => {
//   try {
//     // Ensure the email is lowercase to avoid case sensitivity issues
//     const email = req.body.email.toLowerCase();
//     const { password } = req.body;
//     console.log(password);

//     console.log("Login attempt for email:", email);

//     const student = await Student.findOne({ email });
   
//     if (!student) {
//       console.log("Student not found with email:", email);
//       return res.status(404).json({ message: 'Student not found' });
//     }

//     // Log hashed password for debugging
//     console.log("Stored hashed password:", student.password);
    
//     // Compare the entered password with the hashed password
//     const isPasswordCorrect = await bcryptjs.compare(password, student.password);
//     console.log("Password comparison result:", isPasswordCorrect);

//     if (!isPasswordCorrect) {
//       return res.status(400).json({ message: 'Invalid credentials' });
//     }

    
//     const token = jwt.sign({ id: student._id, role: 'student' }, process.env.JWT_SECRET, { expiresIn: '1h' });

//     res.status(200).json({ token });
//   } catch (error) {
//     console.error("Error during login:", error);
//     res.status(500).json({ message: 'Something went wrong' });
//   }
// };


exports.getStudentProfile = async (req, res) => {
  try {
    const student = await Student.findById(req.userId).select('-password');
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }

    res.status(200).json(student);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong' });
  }
};

exports.updateStudentProfile = async (req, res) => {
  try {
    const { name, email } = req.body;

    const updatedStudent = await Student.findByIdAndUpdate(
      req.userId,
      { name, email },
      { new: true }
    ).select('-password');

    res.status(200).json(updatedStudent);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong' });
  }
};


exports.getEligibleSubjects = async (req, res) => {
  try {
    const student = await Student.findById(req.userId);

    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }

    const eligibleSubjects = await Subject.find({
      eligibility: student.dept,
      sem: student.sem, 
    });

    res.status(200).json({
      message: 'Eligible subjects fetched successfully',
      electives: eligibleSubjects,
    });
  } catch (error) {
    console.error('Error fetching eligible subjects:', error);
    res.status(500).json({ message: 'Something went wrong' });
  }
};

exports.ChooseElective = async (req, res) => {
  try {
    const { selectedElectives } = req.body;

    const validSubjects = await Subject.find({ _id: { $in: selectedElectives } });
    if (validSubjects.length !== selectedElectives.length) {
      return res.status(400).json({ message: 'One or more electives are invalid' });
    }

    const currentTime = new Date().toISOString();

    const updatedStudent = await Student.findByIdAndUpdate(
      req.userId,
      {
        $set: {
          choices: selectedElectives, 
          Time: currentTime,         
        },
      },
      { new: true }
    ).populate('choices');

    if (!updatedStudent) {
      return res.status(404).json({ message: 'Student not found' });
    }

    res.status(200).json({
      message: 'Electives chosen successfully',
      choices: updatedStudent.choices,
      time: updatedStudent.time, 
    });
  } catch (error) {
    console.error('Error choosing electives:', error);
    res.status(500).json({ message: 'Something went wrong' });
  }
};
exports.ChooseElective2 = async (req, res) => {
  try {
    const { selectedElectives } = req.body;

    const validSubjects = await Subject.find({ _id: { $in: selectedElectives } });
    if (validSubjects.length !== selectedElectives.length) {
      return res.status(400).json({ message: 'One or more electives are invalid' });
    }

    const currentTime = new Date().toISOString();

    const updatedStudent = await Student.findByIdAndUpdate(
      req.userId,
      {
        $set: {
          choices2: selectedElectives, 
          Time: currentTime,        
        },
      },
      { new: true }
    ).populate('choices'); 

    if (!updatedStudent) {
      return res.status(404).json({ message: 'Student not found' });
    }

    res.status(200).json({
      message: 'Electives chosen successfully',
      choices: updatedStudent.choices,
      time: updatedStudent.time,
    });
  } catch (error) {
    console.error('Error choosing electives:', error);
    res.status(500).json({ message: 'Something went wrong' });
  }
};

exports.getStudentDetails = async (req, res) => {
  try {
      const student = await Student.findById(req.userId)
          .populate("subjects", "name code") 
          .select("-password");

      if (!student) {
          return res.status(404).json({ message: "Student not found" });
      }

      res.status(200).json({ student });
  } catch (error) {
      console.error("Error fetching student details:", error);
      res.status(500).json({ message: "Failed to fetch student details" });
  }
};
exports.clearelectives = async (req, res) => {
  try {
    const updatedStudent = await Student.findByIdAndUpdate(
      req.userId, 
      { $set: { choices: [] } }, 
      { new: true } 
    );

    if (!updatedStudent) {
      return res.status(404).json({ message: 'Student not found.' });
    }

    res.status(200).json({ message: 'Choices cleared successfully.' });
  } catch (error) {
    console.error("Error clearing choices:", error); // Log the error
    res.status(500).json({ message: 'Failed to clear choices.', error });
  }
};


