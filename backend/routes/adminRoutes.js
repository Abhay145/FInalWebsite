// src/routes/adminRoutes.js
const express = require('express');
const { registerAdmin, loginAdmin, getAllStudents, getAllProfessors, assignBasedOnChoices,assignFallbackElectives,clearSubjectsForAllStudents, getstudents,checkAdminRole, getFilledCounts, exportUnfilledStudents, uploadStudentsExcel, uploadSubjectsExcel} = require('../controllers/adminController.js');
const { authMiddleware, adminMiddleware } = require('../middleware/authMiddleware.js');
const multer = require("multer")
const upload = multer({ storage: multer.memoryStorage() })


const router = express.Router();

router.post('/register', registerAdmin);
router.post('/login',loginAdmin);
router.get('/students', authMiddleware, adminMiddleware, getAllStudents);
router.get('/filled-counts', authMiddleware, adminMiddleware, getFilledCounts);
router.get('/unfilled-students', authMiddleware, adminMiddleware, exportUnfilledStudents);
router.post( '/upload-students',upload.single("file"), authMiddleware,adminMiddleware,uploadStudentsExcel);
router.post( '/upload-subjects',upload.single("file"), authMiddleware,adminMiddleware,uploadSubjectsExcel);
router.get('/professors', authMiddleware, adminMiddleware, getAllProfessors);
router.post('/chosen-electives', authMiddleware, adminMiddleware,assignBasedOnChoices );
router.post('/nonchosen-electives', authMiddleware, adminMiddleware,assignFallbackElectives );
router.get('/check-admin', checkAdminRole);

router.post('/substudents', getstudents );
router.delete('/electives',clearSubjectsForAllStudents );

module.exports = router;
