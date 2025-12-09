const { pool } = require("../config/db");
const ChiTieuModel = require('../models/ChiTieuModel');
const TuyenSinhModel = require('../models/TuyenSinhModel.js');

class TuyenSinhController {

    //NHẬP CHỈ TIÊU TUYỂN SINH (Giữ nguyên)
    static async nhapChiTieu(req, res) {
        try {
            const { maTruong, namHoc, soLuong } = req.body;

            // --- VALIDATION ---
            if (!maTruong || !namHoc || soLuong == null)
                return res.status(400).json({ message: "Thiếu dữ liệu cần thiết" });

            const regexNam = /^\d{4}-\d{4}$/;
            if (!regexNam.test(namHoc))
                return res.status(400).json({ message: "Năm học không đúng định dạng (yyyy-yyyy)" });

            if (isNaN(soLuong) || soLuong <= 0)
                return res.status(400).json({ message: "Số lượng chỉ tiêu phải là số dương" });
            // -------------------------------

            // GỌI MODEL ĐỂ THỰC HIỆN UPSERT
            const result = await ChiTieuModel.upsertChiTieu({ maTruong, namHoc, soLuong });

            if (result.action === 'UPDATE') {
                return res.status(200).json({
                    message: "Cập nhật chỉ tiêu thành công",
                    maChiTieu: result.maChiTieu,
                });
            } else {
                return res.status(201).json({
                    message: "Thêm chỉ tiêu thành công",
                    maChiTieu: result.maChiTieu,
                });
            }
        } catch (error) {
            console.error(error);
            return res.status(500).json({ message: "Lỗi server nội bộ", error: error.message });
        }
    }

    // LẤY DANH SÁCH TRƯỜNG THPT (GET) (Giữ nguyên)
    static async getTruongList(req, res) {
        try {
            const [schools] = await pool.query(
                `SELECT maTruong, tenTruong FROM truong`
            );
            return res.status(200).json(schools);

        } catch (error) {
            console.error("Lỗi server khi lấy danh sách trường:", error);
            return res.status(500).json({ 
                message: "Không thể tải danh sách trường THPT.", 
                error: error.message 
            });
        }
    }

    /* 🆕 Chức năng mới: Hỗ trợ nhập điểm thi */

    // 1. Lấy danh sách phòng thi (Giữ nguyên)
    static async getRooms(req, res) {
        try {
            // Lấy TẤT CẢ phòng thi hiện có trong bảng phongthi
            const [rooms] = await pool.query(
                `SELECT maPhongThi, tenPhongThi, maTruong FROM phongthi ORDER BY tenPhongThi`
            );

            if (rooms.length === 0) {
                 return res.status(404).json({ message: "Không tìm thấy phòng thi nào." });
            }

            return res.status(200).json(rooms);
        } catch (error) {
            console.error("Lỗi server khi lấy danh sách phòng thi:", error);
            return res.status(500).json({ 
                message: "Không thể tải danh sách phòng thi.", 
                error: error.message 
            });
        }
    }

    // 2. Lấy danh sách thí sinh theo phòng thi (Giữ nguyên)

    static async getCandidatesByRoom(req, res) {
        try {
            const { maPhongThi, namHoc } = req.query; 

            if (!maPhongThi || !namHoc) 
                return res.status(400).json({ message: "Thiếu mã phòng thi hoặc năm học." });

            const sqlQuery = `
                SELECT
                    ts.maThiSinh,
                    ts.hoTen,
                    COALESCE(dt.diemToan, NULL) AS diemToan,
                    COALESCE(dt.diemVan, NULL) AS diemVan,
                    COALESCE(dt.diemAnh, NULL) AS diemAnh,
                    -- Lấy maTruong từ nguyenvong (NV1) vì đây là hàm nhập điểm, chưa có KQXT
                    nv.NV1 AS maTruongDangKy
                FROM thisinh ts
                LEFT JOIN diemthi dt ON ts.maThiSinh = dt.maThiSinh AND dt.namHoc = ?
                LEFT JOIN nguyenvong nv ON ts.maThiSinh = nv.maThiSinh
                WHERE ts.maPhongThi = ?
                ORDER BY ts.maThiSinh
            `.trim();

            const [candidates] = await pool.query(
                sqlQuery,
                [namHoc, maPhongThi] // Bỏ tham số namHoc thứ 2 vì đã sửa JOIN
            );

            if (candidates.length === 0) {
                return res.status(404).json({ message: "Không tìm thấy thí sinh nào trong phòng này." });
            }

            // Map lại dữ liệu để dễ hiển thị trên frontend
            const result = candidates.map(c => ({
                maThiSinh: c.maThiSinh,
                hoTen: c.hoTen,
                monCanNhap: [
                    { tenMon: "Toán", diemDaNhap: c.diemToan, tenTruongDb: 'diemToan' },
                    { tenMon: "Văn", diemDaNhap: c.diemVan, tenTruongDb: 'diemVan' },
                    { tenMon: "Anh", diemDaNhap: c.diemAnh, tenTruongDb: 'diemAnh' },
                ],
                // maTruong là nguyện vọng 1. Cần thiết để gọi API nhập điểm
                maTruongDangKy: c.maTruongDangKy 
            }));

            return res.status(200).json(result);
        } catch (error) {
            console.error("Lỗi server khi lấy danh sách thí sinh:", error);
            return res.status(500).json({ 
                message: "Không thể tải danh sách thí sinh theo phòng thi.", 
                error: error.message 
            });
        }
    }
    /* End of New Admission Functions */

    //NHẬP ĐIỂM THI TUYỂN SINH (Giữ nguyên)
    static async nhapDiemThi(req, res) {
        const danhSachDiem = req.body;
        
        // --- VALIDATION CƠ BẢN ---
        if (!Array.isArray(danhSachDiem) || danhSachDiem.length === 0) {
            return res.status(400).json({ message: "Dữ liệu gửi lên không hợp lệ (Cần là một mảng dữ liệu điểm)." });
        }
        
        const results = [];
        const failedCandidates = [];
        const regexNam = /^\d{4}-\d{4}$/;

        for (const data of danhSachDiem) {
            // LƯU Ý: maTruong được truyền từ frontend, đây là NV1 của thí sinh
            const { maThiSinh, maTruong, diemToan, diemVan, diemAnh, namHoc } = data; 
            
            let status = 'SUCCESS';
            let message = 'Nhập/Cập nhật điểm thành công';

            try {
                // --- VALIDATION CHI TIẾT CHO TỪNG THÍ SINH ---
                if (!namHoc || !regexNam.test(namHoc)) {
                    status = 'FAILURE';
                    message = "Năm học không đúng định dạng (yyyy-yyyy)";
                } else if (!maThiSinh ) { 
                    status = 'FAILURE';
                    message = "Thiếu dữ liệu cần thiết: Mã TS";
                } else {
                    const diem = [diemToan, diemVan, diemAnh];
                    if (diem.some((d) => isNaN(parseFloat(d)))) {
                        status = 'FAILURE';
                        message = "Điểm phải là số";
                    } else if (diem.some((d) => parseFloat(d) < 0 || parseFloat(d) > 10)) {
                        status = 'FAILURE';
                        message = "Điểm phải trong khoảng 0 - 10";
                    } else if (!(await TuyenSinhModel.checkThiSinhExist(maThiSinh))) {
                        status = 'FAILURE';
                        message = "Thí sinh không tồn tại trong hệ thống.";
                    } else {
                        // --- 1. GỌI MODEL ĐỂ THỰC HIỆN UPSERT ĐIỂM THÔ ---
                        const diemResult = await TuyenSinhModel.upsertDiemThi({
                            maThiSinh, diemToan, diemVan, diemAnh, namHoc
                        });
                        
                        // --- 2. GỌI LOGIC KHỞI TẠO KQXT CHO TẤT CẢ NV ---
                        const kqxtResult = await TuyenSinhModel.upsertKetQuaXetTuyen(maThiSinh, namHoc, diemResult.tongDiem);
                        
                        if (kqxtResult.action === 'FAILURE') {
                            status = 'FAILURE';
                            message = kqxtResult.message;
                        } else {
                            message = `(${diemResult.diemAction.includes('UPDATE') ? 'Cập nhật' : 'Nhập'} thành công. ${kqxtResult.successCount} NV được cập nhật)`;
                        }
                    }
                }
            } catch (error) {
                // Bắt lỗi từ Model/DB
                console.error(`Lỗi khi xử lý thí sinh ${maThiSinh}:`, error.message);
                status = 'FAILURE';
                message = `Lỗi server nội bộ: ${error.message}`; 
            }

            // Ghi nhận kết quả
            results.push({ maThiSinh, status, message });

            if (status === 'FAILURE') {
                failedCandidates.push(maThiSinh);
            }
        }

        // --- TRẢ VỀ KẾT QUẢ TỔNG HỢP ---
        if (failedCandidates.length === danhSachDiem.length) {
            // Tất cả đều thất bại
            return res.status(500).json({ 
                message: "Thất bại: Không có dữ liệu điểm nào được lưu thành công.",
                failedCount: failedCandidates.length,
                failedCandidates: failedCandidates,
                details: results
            });
        }
        
        if (failedCandidates.length > 0) {
            // Có một vài thất bại
            return res.status(202).json({ 
                message: `Lưu hoàn tất, nhưng có ${failedCandidates.length} thí sinh thất bại.`,
                successCount: danhSachDiem.length - failedCandidates.length,
                failedCandidates: failedCandidates,
                details: results
            });
        }

        // Tất cả đều thành công
        return res.status(200).json({ 
            message: `Lưu điểm thành công cho ${danhSachDiem.length} thí sinh.`,
            successCount: danhSachDiem.length,
            details: results
        });
    }

    static async getInitialAdmissionData(req, res) {
        try {
            const { maTruong, namHoc } = req.query;

            if (!maTruong || !namHoc) {
                return res.status(400).json({ message: "Thiếu mã trường hoặc năm học." });
            }

            // 1. Lấy Chỉ tiêu
            const chiTieu = await ChiTieuModel.getQuota(maTruong, namHoc);

            // ⭐ ĐÃ SỬA LỖI 1: Lấy Số lượng đăng ký bằng cách đếm thí sinh đã có kết quả xét tuyển
            const [registeredCountResult] = await pool.query(
                `SELECT COUNT(kq.maThiSinh) AS soDangKy
                 FROM ketquaxettuyen kq
                 WHERE kq.maTruong = ? AND kq.namHoc = ?`,
                [maTruong, namHoc]
            );
            const soDangKy = registeredCountResult[0].soDangKy || 0;


            // 3. Lấy kết quả xét tuyển cuối cùng (nếu đã chạy)
            let diemChuan = 0;
            let soTrungTuyen = 0;
            let ketQuaChiTiet = [];
            
            // BỔ SUNG JOIN nguyenvong để lấy NV1, NV2, NV3
            const [finalResults] = await pool.query(
                `
                SELECT 
                    kq.maThiSinh, 
                    ts.hoTen, 
                    dt.diemToan, 
                    dt.diemVan, 
                    dt.diemAnh, 
                    kq.diemTrungTuyen AS tongDiem, 
                    kq.trangThai,
                    nv.NV1, nv.NV2, nv.NV3 
                FROM 
                    ketquaxettuyen kq 
                JOIN 
                    thisinh ts ON kq.maThiSinh = ts.maThiSinh 
                JOIN 
                    diemthi dt ON kq.maThiSinh = dt.maThiSinh AND kq.namHoc = dt.namHoc
                JOIN
                    nguyenvong nv ON kq.maThiSinh = nv.maThiSinh
                WHERE 
                    kq.maTruong=? AND kq.namHoc=? 
                ORDER BY kq.trangThai ASC, tongDiem DESC
                `,
                [maTruong, namHoc]
            );

            if (finalResults.length > 0) {
                // Ánh xạ lại trạng thái NV xét tuyển
                ketQuaChiTiet = finalResults.map(kq => {
                    let nguyenvongXetTuyen = '';
                    if(kq.trangThai.includes('Trúng tuyển NV')) {
                        nguyenvongXetTuyen = kq.trangThai.split(' ')[1];
                    } else if (kq.maTruong === kq.NV1) {
                        nguyenvongXetTuyen = 'NV1';
                    } else if (kq.maTruong === kq.NV2) {
                        nguyenvongXetTuyen = 'NV2';
                    } else if (kq.maTruong === kq.NV3) {
                        nguyenvongXetTuyen = 'NV3';
                    }
                    
                    return {
                        maThiSinh: kq.maThiSinh,
                        hoTen: kq.hoTen,
                        diemToan: kq.diemToan,
                        diemVan: kq.diemVan,
                        diemAnh: kq.diemAnh,
                        tongDiem: kq.tongDiem,
                        trangThai: kq.trangThai,
                        nguyenvongXetTuyen: nguyenvongXetTuyen 
                    };
                });

                soTrungTuyen = ketQuaChiTiet.filter(kq => kq.trangThai.includes('Trúng tuyển NV')).length;

                // Tìm điểm chuẩn cuối cùng
                const [lastAdmitted] = await pool.query(
                    `SELECT diemTrungTuyen FROM ketquaxettuyen 
                     WHERE maTruong=? AND namHoc=? AND trangThai LIKE 'Trúng tuyển NV%' 
                     ORDER BY diemTrungTuyen ASC LIMIT 1`, 
                    [maTruong, namHoc]
                );
                if (lastAdmitted.length > 0) diemChuan = lastAdmitted[0].diemTrungTuyen;
            }

            // Trả về dữ liệu tổng hợp
            return res.status(200).json({ 
                chiTieu: chiTieu || 0,
                diemChuan: diemChuan,
                soDangKy: soDangKy,
                soTrungTuyen: soTrungTuyen,
                ketQuaChiTiet: ketQuaChiTiet,
            });

        } catch (error) {
            console.error("Lỗi server khi lấy dữ liệu ban đầu:", error);
            return res.status(500).json({ 
                message: "Không thể tải dữ liệu chỉ tiêu và đăng ký.", 
                error: error.message 
            });
        }
    }
    
    // ----------------------------------------------------------------------
    // HÀM XÉT TUYỂN CỤ THỂ (LOGIC CỐT LÕI)
    // ----------------------------------------------------------------------
    
    //XÉT TUYỂN THEO NGUYỆN VỌNG (Sở GD&ĐT) (Đã tối ưu kết quả chi tiết)
    static async xetTuyen(req, res, phase = 0, pool, maTruongHienTai, daTrungTuyenGlobalMap = {}) {
        const maTruong = maTruongHienTai || req.body.maTruong;
        const namHoc = req.body.namHoc;
        const currentPhase = phase || 1;

        try {
            // 0️⃣ Kiểm tra đầu vào
            if (!maTruong || !namHoc) return { error: "Thiếu mã trường hoặc năm học." };
            const regexNam = /^\d{4}-\d{4}$/;
            if (!regexNam.test(namHoc)) return { error: "Năm học không đúng định dạng (yyyy-yyyy)." };

            // 1️⃣ Lấy chỉ tiêu tuyển sinh
            const chiTieu = await ChiTieuModel.getQuota(maTruong, namHoc);
            if (chiTieu === null) return { error: "Chưa có chỉ tiêu cho trường này." };

            // Reset trạng thái nếu là pha 1 (cho những thí sinh đăng ký NV1 vào trường này)
            if (currentPhase === 1) {
                // Chỉ reset những người đang là 'Chờ xét tuyển' hoặc 'Không trúng tuyển (Rớt NVX)'
                await pool.query("UPDATE ketquaxettuyen SET trangThai='Chờ xét tuyển' WHERE maTruong=? AND namHoc=? AND (trangThai LIKE 'Trúng tuyển NV%')", [maTruong, namHoc]);
            }

            // Lấy điểm thô (diemToan, diemVan, diemAnh) cho tất cả thí sinh đăng ký vào trường này
            const [allScores] = await pool.query(
                `
                SELECT 
                    kq.maThiSinh, 
                    kq.diemTrungTuyen, 
                    dt.diemToan, 
                    dt.diemVan, 
                    dt.diemAnh 
                FROM 
                    ketquaxettuyen kq
                JOIN 
                    diemthi dt ON kq.maThiSinh = dt.maThiSinh AND kq.namHoc = dt.namHoc
                WHERE 
                    kq.maTruong=? AND kq.namHoc=?
                `, 
                [maTruong, namHoc]
            );
            
            if (allScores.length === 0) return { error: "Không có dữ liệu thí sinh." };

            let count = 0; // Đếm số lượng trúng tuyển trong lượt xét này
            const daTrungTuyenLocal = new Set();
            const diemLietSet = new Set();
            const diemLietIDs = [];

            // Xử lý điểm liệt (Lọc và Ghi trạng thái điểm liệt)
            for (const scoreRow of allScores) {
                const diem = [scoreRow.diemToan, scoreRow.diemVan, scoreRow.diemAnh];
                if (diem.some(d => d < 1)) {
                    diemLietIDs.push(scoreRow.maThiSinh);
                    diemLietSet.add(scoreRow.maThiSinh);
                }
            }

            if (diemLietIDs.length > 0) {
                await TuyenSinhModel.updateDiemLietStatus(diemLietIDs, maTruong, namHoc); 
            }

            // Lấy map trạng thái trúng tuyển toàn cục 
            if (Object.keys(daTrungTuyenGlobalMap).length === 0) {
                 const [trungTuyenGlobal] = await pool.query("SELECT maThiSinh, trangThai FROM ketquaxettuyen WHERE namHoc=? AND trangThai LIKE 'Trúng tuyển NV%'", [namHoc]);
                 trungTuyenGlobal.forEach(row => {
                     const currentNV = parseInt(row.trangThai.replace('Trúng tuyển NV', ''));
                     if (!daTrungTuyenGlobalMap[row.maThiSinh] || currentNV < daTrungTuyenGlobalMap[row.maThiSinh].nv) {
                         daTrungTuyenGlobalMap[row.maThiSinh] = { nv: currentNV, status: row.trangThai };
                     }
                 });
            }

            // 2️⃣ XÉT TUYỂN GIAI ĐOẠN HIỆN TẠI (NV1, NV2 hoặc NV3)
            const nv = currentPhase;
            // Lấy danh sách thí sinh đăng ký NV hiện tại vào trường này
            const [nvList] = await pool.query(`SELECT maThiSinh FROM nguyenvong WHERE NV${nv} = ?`, [maTruong]);

            const currentNVList = nvList
                 .map(nvRow => {
                     const score = allScores.find(s => s.maThiSinh === nvRow.maThiSinh);
                     return score ? { maThiSinh: nvRow.maThiSinh, diemTrungTuyen: score.diemTrungTuyen } : null;
                 })
                 .filter(row => {
                     if (row === null) return false;
                     // Lọc thí sinh đã trúng tuyển ở NV ưu tiên hơn (Nguyên tắc ưu tiên NV)
                     const globalStatus = daTrungTuyenGlobalMap[row.maThiSinh];
                     
                     // CHỈ LOẠI KHI ĐÃ TRÚNG NV ƯU TIÊN HƠN (SỐ NHỎ HƠN)
                     if (globalStatus && globalStatus.nv < nv) { return false; } 
                     
                     // Lọc thí sinh bị điểm liệt
                     if (diemLietSet.has(row.maThiSinh)) return false; 
                     
                     return true;
                 })
                 .sort((a, b) => b.diemTrungTuyen - a.diemTrungTuyen); // Sắp xếp giảm dần theo tổng điểm

            // Tiến hành xét tuyển (Trúng tuyển)
            for (const row of currentNVList) {
                // ⭐ BỔ SUNG KIỂM TRA TOÀN CỤC TRƯỚC KHI XÉT TIẾP ⭐
                const currentGlobalStatus = daTrungTuyenGlobalMap[row.maThiSinh];
                if (currentGlobalStatus && currentGlobalStatus.nv < nv) { 
                    // Nếu thí sinh đã trúng tuyển ở NV ưu tiên hơn (nhỏ hơn nv), bỏ qua thí sinh này
                    continue; 
                }
                // ⭐ KẾT THÚC KIỂM TRA ⭐
                
                if (count >= chiTieu) break;
                let label = `Trúng tuyển NV${nv}`;
                await pool.query("UPDATE ketquaxettuyen SET trangThai=? WHERE maThiSinh=? AND maTruong=?", [label, row.maThiSinh, maTruong]);
                daTrungTuyenLocal.add(row.maThiSinh);
                // Cập nhật trạng thái trúng tuyển toàn cục ngay lập tức (cho các phase sau)
                daTrungTuyenGlobalMap[row.maThiSinh] = { nv: nv, status: label }; 
                count++;
            }
            
            // ⭐ FIX LOGIC ƯU TIÊN NV: CẬP NHẬT TRẠNG THÁI KHÔNG TRÚNG TUYỂN CỦA PHA HIỆN TẠI
            const admittedMaThiSinhSet = new Set(Array.from(daTrungTuyenLocal));
            const rớtNVMaThiSinhs = currentNVList
                .map(row => row.maThiSinh)
                .filter(maTS => !admittedMaThiSinhSet.has(maTS)); // Những người rớt NV hiện tại (vì hết chỉ tiêu)

            // Lọc những người rớt NV hiện tại nhưng chưa bị điểm liệt
            const rớtNVChuaLiet = rớtNVMaThiSinhs.filter(maTS => !diemLietSet.has(maTS));
            
            if (rớtNVChuaLiet.length > 0) {
                const statusRớt = `Không trúng tuyển (Rớt NV${nv})`;
                await pool.query(
                    // Cập nhật trạng thái cho những người rớt NV hiện tại (không bị điểm liệt)
                    `UPDATE ketquaxettuyen SET trangThai=? WHERE maThiSinh IN (?) AND maTruong=? AND namHoc=?`,
                    [statusRớt, rớtNVChuaLiet, maTruong, namHoc]
                );
            }

            // 3️⃣ XÁC ĐỊNH ĐIỂM CHUẨN
            let diemChuan = 0;
            if (count > 0) {
                const [lastAdmitted] = await pool.query(`SELECT diemTrungTuyen FROM ketquaxettuyen WHERE maTruong=? AND namHoc=? AND trangThai LIKE 'Trúng tuyển NV%' ORDER BY diemTrungTuyen ASC LIMIT 1`, [maTruong, namHoc]);
                if (lastAdmitted.length > 0) diemChuan = lastAdmitted[0].diemTrungTuyen;
            }

            // 4️⃣ Lấy kết quả chi tiết
            const [ketQuaChiTiet] = await pool.query(
                `
                SELECT 
                    kq.maThiSinh, 
                    ts.hoTen, 
                    dt.diemToan, 
                    dt.diemVan, 
                    dt.diemAnh, 
                    kq.diemTrungTuyen AS tongDiem, 
                    kq.trangThai,
                    nv.NV1, nv.NV2, nv.NV3 
                FROM 
                    ketquaxettuyen kq 
                JOIN 
                    thisinh ts ON kq.maThiSinh = ts.maThiSinh 
                JOIN 
                    diemthi dt ON kq.maThiSinh = dt.maThiSinh AND kq.namHoc = dt.namHoc
                JOIN
                    nguyenvong nv ON kq.maThiSinh = nv.maThiSinh
                WHERE 
                    kq.maTruong=? AND kq.namHoc=? 
                ORDER BY kq.trangThai ASC, tongDiem DESC
                `,
                [maTruong, namHoc]
            );

            // FIX: Ánh xạ trạng thái điểm liệt và thêm trường nguyenvongXetTuyen
            const finalKetQua = ketQuaChiTiet.map(kq => {
                const isDiemLiet = allScores.find(s => s.maThiSinh === kq.maThiSinh && (s.diemToan < 1 || s.diemVan < 1 || s.diemAnh < 1));
                
                let nguyenvongXetTuyen = '';
                if(kq.trangThai.includes('Trúng tuyển NV')) {
                    nguyenvongXetTuyen = kq.trangThai.split(' ')[1];
                } else if (kq.maTruong === kq.NV1) {
                    nguyenvongXetTuyen = 'NV1';
                } else if (kq.maTruong === kq.NV2) {
                    nguyenvongXetTuyen = 'NV2';
                } else if (kq.maTruong === kq.NV3) {
                    nguyenvongXetTuyen = 'NV3';
                }

                if (isDiemLiet && !kq.trangThai.includes('Trúng tuyển NV')) {
                    kq.trangThai = "Không trúng tuyển (Điểm liệt)";
                }
                // Xử lý logic trúng tuyển NV cao hơn ở trường khác
                const globalStatus = daTrungTuyenGlobalMap[kq.maThiSinh];
                if (globalStatus && nguyenvongXetTuyen && globalStatus.nv < parseInt(nguyenvongXetTuyen.replace('NV', '')) && !kq.trangThai.includes('Trúng tuyển NV')) {
                    kq.trangThai = `Không trúng tuyển (Đã trúng tuyển NV${globalStatus.nv})`;
                }
                
                return {
                    ...kq,
                    nguyenvongXetTuyen: nguyenvongXetTuyen
                };
            });

            // Nếu là call API đơn lẻ, trả về kết quả qua res
            if (!maTruongHienTai) {
                return res.status(200).json({ success: true, maTruong, soTrungTuyen: count, diemChuan, ketQuaChiTiet: finalKetQua });
            }
            
            // Nếu là gọi nội bộ từ runGlobalAdmissions, trả về object
            return { success: true, maTruong, soTrungTuyen: count, diemChuan, ketQuaChiTiet: finalKetQua };

        } catch (error) {
            console.error(error);
            if (!maTruongHienTai) {
                return res.status(500).json({ error: error.message });
            }
            return { error: error.message };
        }
    }

    // Hàm điều phối xét tuyển (ĐÃ SỬA LỖI ĐỒNG BỘ)
    static async runGlobalAdmissions(req, res) {
        try {
            const { namHoc } = req.body;
            
            if (!namHoc) return res.status(400).json({ message: "Thiếu năm học." });
            const regexNam = /^\d{4}-\d{4}$/;
            if (!regexNam.test(namHoc)) return res.status(400).json({ error: "Năm học không đúng định dạng (yyyy-yyyy)." });

            // 1. Lấy danh sách TẤT CẢ các mã trường cần xét tuyển
            const allSchools = await TuyenSinhModel.getSchoolsWithQuota(namHoc);

            if (allSchools.length === 0) {
                return res.status(400).json({ message: "Không tìm thấy trường nào có chỉ tiêu cho năm học này." });
            }

            const resultsSummary = [];

            // --- GIAI ĐOẠN 1, 2, 3: XÉT TUYỂN TỐI ƯU ---
            
            for (let phase = 1; phase <= 3; phase++) {
                
                // ⭐ BƯỚC QUAN TRỌNG: TẢI LẠI TRẠNG THÁI GLOBAL MỚI NHẤT TỪ DB ⭐
                // Phải tải lại để đảm bảo trạng thái trúng tuyển của phase trước đã được commit và có hiệu lực
                const daTrungTuyenGlobalMap = {};
                const [trungTuyenGlobalUpdate] = await pool.query(
                    "SELECT maThiSinh, trangThai FROM ketquaxettuyen WHERE namHoc=? AND trangThai LIKE 'Trúng tuyển NV%'",
                    [namHoc]
                );
                
                trungTuyenGlobalUpdate.forEach(row => {
                    const currentNV = parseInt(row.trangThai.replace('Trúng tuyển NV', ''));
                    // Nếu trạng thái trong DB tốt hơn (NV nhỏ hơn), thì sử dụng trạng thái đó
                    if (!daTrungTuyenGlobalMap[row.maThiSinh] || currentNV < daTrungTuyenGlobalMap[row.maThiSinh].nv) {
                        daTrungTuyenGlobalMap[row.maThiSinh] = { nv: currentNV, status: row.trangThai };
                    }
                });
                // ⭐ KẾT THÚC TẢI LẠI TRẠNG THÁI ⭐


                // Chạy xét tuyển cho TẤT CẢ các trường trong giai đoạn hiện tại
                for (const maTruong of allSchools) {
                    const result = await TuyenSinhController.xetTuyen(
                        { body: req.body, pool },
                        res,
                        phase,
                        pool,
                        maTruong,
                        daTrungTuyenGlobalMap // Truyền map đã được cập nhật
                    );

                    if (result.success) {
                        resultsSummary.push({ maTruong, nv: phase, soTrungTuyen: result.soTrungTuyen, diemChuan: result.diemChuan });
                    }
                }
            }
            // ---------------------------------------------------------------------

            // 4. Thu thập kết quả chi tiết CUỐI CÙNG (Cũng cần tải lại trạng thái global lần cuối)
            let allFinalResults = [];
            // TẢI LẠI GLOBAL MAP LẦN CUỐI CHO LOGIC HIỂN THỊ TRẠNG THÁI
            const daTrungTuyenGlobalMapFinal = {};
            const [trungTuyenGlobalFinal] = await pool.query(
                "SELECT maThiSinh, trangThai FROM ketquaxettuyen WHERE namHoc=? AND trangThai LIKE 'Trúng tuyển NV%'",
                [namHoc]
            );
            trungTuyenGlobalFinal.forEach(row => {
                const currentNV = parseInt(row.trangThai.replace('Trúng tuyển NV', ''));
                if (!daTrungTuyenGlobalMapFinal[row.maThiSinh] || currentNV < daTrungTuyenGlobalMapFinal[row.maThiSinh].nv) {
                    daTrungTuyenGlobalMapFinal[row.maThiSinh] = { nv: currentNV, status: row.trangThai };
                }
            });


            for (const maTruong of allSchools) {
                const [ketQuaChiTiet] = await pool.query(
                    `
                    SELECT 
                        kq.maThiSinh, 
                        ts.hoTen, 
                        dt.diemToan, 
                        dt.diemVan, 
                        dt.diemAnh, 
                        kq.diemTrungTuyen AS tongDiem, 
                        kq.trangThai,
                        nv.NV1, nv.NV2, nv.NV3
                    FROM 
                        ketquaxettuyen kq 
                    JOIN 
                        thisinh ts ON kq.maThiSinh = ts.maThiSinh 
                    JOIN 
                        diemthi dt ON kq.maThiSinh = dt.maThiSinh AND kq.namHoc = dt.namHoc
                    JOIN
                        nguyenvong nv ON kq.maThiSinh = nv.maThiSinh
                    WHERE 
                        kq.maTruong=? AND kq.namHoc=? 
                    ORDER BY kq.trangThai ASC, tongDiem DESC
                    `,
                    [maTruong, namHoc]
                );

                // Lấy điểm thô để kiểm tra điểm liệt
                const [allScoresForMapping] = await pool.query(
                    `
                    SELECT 
                        dt.maThiSinh, dt.diemToan, dt.diemVan, dt.diemAnh 
                    FROM diemthi dt
                    JOIN ketquaxettuyen kq ON dt.maThiSinh = kq.maThiSinh AND dt.namHoc = kq.namHoc
                    WHERE kq.maTruong=? AND kq.namHoc=?
                    `, 
                    [maTruong, namHoc]
                );
                
                const diemLietMap = {};
                for (const scoreRow of allScoresForMapping) {
                    const diem = [scoreRow.diemToan, scoreRow.diemVan, scoreRow.diemAnh];
                    if (diem.some(d => d < 1)) {
                        diemLietMap[scoreRow.maThiSinh] = true;
                    }
                }

                const finalKetQua = ketQuaChiTiet.map(kq => {
                    let nguyenvongXetTuyen = '';
                    if(kq.trangThai.includes('Trúng tuyển NV')) {
                        nguyenvongXetTuyen = kq.trangThai.split(' ')[1];
                    } else if (kq.maTruong === kq.NV1) {
                        nguyenvongXetTuyen = 'NV1';
                    } else if (kq.maTruong === kq.NV2) {
                        nguyenvongXetTuyen = 'NV2';
                    } else if (kq.maTruong === kq.NV3) {
                        nguyenvongXetTuyen = 'NV3';
                    }

                    if (diemLietMap[kq.maThiSinh] && !kq.trangThai.includes('Trúng tuyển NV')) {
                        kq.trangThai = "Không trúng tuyển (Điểm liệt)";
                    }
                    // Xử lý logic trúng tuyển NV cao hơn ở trường khác (SỬ DỤNG MAP FINAL)
                    const globalStatus = daTrungTuyenGlobalMapFinal[kq.maThiSinh];
                    if (globalStatus && nguyenvongXetTuyen && globalStatus.nv < parseInt(nguyenvongXetTuyen.replace('NV', '')) && !kq.trangThai.includes('Trúng tuyển NV')) {
                        kq.trangThai = `Không trúng tuyển (Đã trúng tuyển NV${globalStatus.nv})`;
                    }
                    
                    return {
                        ...kq,
                        nguyenvongXetTuyen: nguyenvongXetTuyen
                    };
                });

                 allFinalResults.push({ maTruong: maTruong, ketQua: finalKetQua || [] });
            }

            // 5. Trả về kết quả tổng hợp
            return res.status(200).json({
                message: "QUY TRÌNH XÉT TUYỂN TOÀN CỤC ĐÃ HOÀN TẤT. Kết quả dưới đây là trạng thái cuối cùng sau khi xét hết 3 nguyện vọng.",
                resultsSummary: resultsSummary,
                ketQuaTuyểnSinhChiTiết: allFinalResults
            });

        } catch (error) {
            console.error(error);
            return res.status(500).json({ message: "Lỗi server nội bộ trong quá trình điều phối", error: error.message });
        }
    }
}

module.exports = TuyenSinhController;