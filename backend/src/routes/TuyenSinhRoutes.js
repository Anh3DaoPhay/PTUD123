const express = require("express");
const router = express.Router();

const tuyenSinhController = require("../controllers/TuyenSinhController"); 


// === CÁC CHỨC NĂNG POST/UPDATE DỮ LIỆU ===
// ✅ Nhập chỉ tiêu tuyển sinh
router.post("/chitieu", tuyenSinhController.nhapChiTieu);

// ✅ Nhập điểm thi tuyển sinh (Thực hiện POST/UPDATE điểm)
router.post("/diemthi", tuyenSinhController.nhapDiemThi);

// Chạy xét tuyển toàn cục (Đã dọn dẹp, chỉ giữ lại một route chính cho runGlobalAdmissions)
router.post('/admissions/runGlobal', tuyenSinhController.runGlobalAdmissions);


// === CÁC CHỨC NĂNG GET DỮ LIỆU CHO FRONTEND ===

// ✅ Lấy danh sách Trường THPT
router.get("/truong/list", tuyenSinhController.getTruongList);

// 🆕 BỔ SUNG: LẤY DỮ LIỆU TRẠNG THÁI XÉT TUYỂN BAN ĐẦU
// Dùng để tải Chỉ tiêu, Điểm chuẩn (nếu có), và Số đăng ký cho frontend
router.get('/initial-data', tuyenSinhController.getInitialAdmissionData); // <--- ĐÃ BỔ SUNG

// ✅ Lấy danh sách Phòng thi (Bước 1 của nhập điểm)
router.get("/rooms", tuyenSinhController.getRooms);

// ✅ Lấy danh sách Thí sinh theo phòng và năm học (Bước 2 của nhập điểm)
// Cần tham số query: ?maPhongThi={id}&namHoc={year}
router.get("/candidates-by-room", tuyenSinhController.getCandidatesByRoom);

module.exports = router;