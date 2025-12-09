const { pool } = require("../config/db");

class TuyenSinhModel {
    
    static async checkThiSinhExist(maThiSinh) {
        // Hàm này giữ nguyên
        try {
            const [thiSinh] = await pool.query("SELECT maThiSinh FROM thisinh WHERE maThiSinh = ?", [maThiSinh]);
            return thiSinh.length > 0;
        } catch (error) {
            throw new Error(`Lỗi DB khi kiểm tra thí sinh: ${error.message}`);
        }
    }

    /**
     * @description CHỈ lưu điểm thô vào bảng diemthi (UPSERT).
     */
    static async upsertDiemThi(data) {
        const { maThiSinh, diemToan, diemVan, diemAnh, namHoc } = data; // Xóa maTruong khỏi destructuring
        let connection;

        const tongDiem = parseFloat(diemToan || 0) + parseFloat(diemVan || 0) + parseFloat(diemAnh || 0);

        try {
            // 1. BẮT ĐẦU TRANSACTION
            connection = await pool.getConnection();
            await connection.beginTransaction();

            // --- GHI 1: UPSERT vào bảng diemthi (Lưu điểm thô) ---
            
            const [existDiem] = await connection.query(
                "SELECT maThiSinh FROM diemthi WHERE maThiSinh = ? AND namHoc = ?",
                [maThiSinh, namHoc]
            );

            let diemAction;
            if (existDiem.length > 0) {
                // TRƯỜNG HỢP UPDATE diemthi
                await connection.query(
                    `UPDATE diemthi SET diemToan=?, diemVan=?, diemAnh=? WHERE maThiSinh=? AND namHoc=?`,
                    [diemToan, diemVan, diemAnh, maThiSinh, namHoc]
                );
                diemAction = 'UPDATE_DIEMTHI';
            } else {
                // TRƯỜNG HỢP INSERT diemthi
                await connection.query(
                    `INSERT INTO diemthi (maThiSinh, namHoc, diemToan, diemVan, diemAnh)
                     VALUES (?, ?, ?, ?, ?)`,
                    [maThiSinh, namHoc, diemToan, diemVan, diemAnh]
                );
                diemAction = 'INSERT_DIEMTHI';
            }
            
            // ⭐ ĐÃ XÓA: GHI 2 (UPSERT vào bảng ketquaxettuyen) khỏi đây.

            await connection.commit();
            
            return {
                diemAction: diemAction,
                tongDiem: tongDiem // Vẫn trả về tổng điểm đã tính
            };

        } catch (error) {
            if (connection) {
                await connection.rollback();
            }
            console.error("LỖI SQL KHI UPSERT ĐIỂM THI (TRANSACTION ROLLBACK):", error);
            throw new Error(`Lỗi DB khi UPSERT điểm thi cho TS ${maThiSinh}: ${error.message}`);
        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
    
    // ⭐ HÀM MỚI: Khởi tạo/Cập nhật KẾT QUẢ XÉT TUYỂN cho TẤT CẢ 3 NV
    static async upsertKetQuaXetTuyen(maThiSinh, namHoc, tongDiem) {
        // 1. Lấy thông tin 3 nguyện vọng của thí sinh
        const [nvRows] = await pool.query(
            `SELECT NV1, NV2, NV3 FROM nguyenvong WHERE maThiSinh = ?`,
            [maThiSinh]
        );
        const nvs = nvRows[0];
        if (!nvs) return { message: 'Không tìm thấy nguyện vọng.', action: 'FAILURE' };

        // 2. Lấy danh sách 3 trường (loại bỏ trường null/rỗng)
        const truongList = [nvs.NV1, nvs.NV2, nvs.NV3].filter(ma => ma && ma !== '');
        if (truongList.length === 0) return { message: 'Không có nguyện vọng hợp lệ.', action: 'FAILURE' };

        let successCount = 0;
        let connection;
        try {
            connection = await pool.getConnection();
            await connection.beginTransaction();

            for (const maTruong of truongList) {
                // 3. Kiểm tra và UPSERT từng trường
                const [existKetQua] = await connection.query(
                    "SELECT maKetQua FROM ketquaxettuyen WHERE maThiSinh = ? AND maTruong = ? AND namHoc = ?",
                    [maThiSinh, maTruong, namHoc]
                );

                if (existKetQua.length > 0) {
                    // UPDATE: Cập nhật tổng điểm (diemTrungTuyen)
                    await connection.query(
                        `UPDATE ketquaxettuyen SET diemTrungTuyen=? WHERE maKetQua=?`,
                        [tongDiem, existKetQua[0].maKetQua]
                    );
                } else {
                    // INSERT: Tạo bản ghi mới
                    const [rows] = await connection.query("SELECT MAX(maKetQua) AS maxMa FROM ketquaxettuyen");
                    let newKetQuaId = "KQ0001";
                    if (rows[0].maxMa) {
                        const num = parseInt(rows[0].maxMa.replace("KQ", "")) + 1;
                        newKetQuaId = "KQ" + num.toString().padStart(4, "0");
                    }

                    await connection.query(
                        `INSERT INTO ketquaxettuyen (maKetQua, trangThai, namHoc, diemTrungTuyen, maThiSinh, maTruong)
                         VALUES (?, 'Chờ xét tuyển', ?, ?, ?, ?)`,
                        [newKetQuaId, namHoc, tongDiem, maThiSinh, maTruong]
                    );
                }
                successCount++;
            }

            await connection.commit();
            return { message: 'Cập nhật KQXT thành công', successCount, action: 'SUCCESS' };

        } catch (error) {
            if (connection) await connection.rollback();
            throw new Error(`Lỗi DB khi UPSERT KQXT đa NV: ${error.message}`);
        } finally {
            if (connection) connection.release();
        }
    }
    
    // --- Các hàm khác giữ nguyên ---

    static async getSchoolsWithQuota(namHoc) {
        try {
            const [schools] = await pool.query(
                "SELECT DISTINCT maTruong FROM chitieutuyensinh WHERE namHoc=?",
                [namHoc]
            );
            return schools.map(row => row.maTruong);
        } catch (error) {
            throw new Error(`Lỗi DB khi lấy danh sách trường có chỉ tiêu: ${error.message}`);
        }
    }
    
    static async updateDiemLietStatus(diemLietIDs, maTruong, namHoc) {
        if (!diemLietIDs || diemLietIDs.length === 0) return;
        try {
            const status = "Không trúng tuyển (Điểm liệt)";
            // Cập nhật trạng thái chỉ cho bản ghi thuộc trường và năm học hiện tại
            await pool.query(
                `UPDATE ketquaxettuyen SET trangThai = ? WHERE maThiSinh IN (?) AND maTruong = ? AND namHoc = ?`,
                [status, diemLietIDs, maTruong, namHoc]
            );
        } catch (error) {
            throw new Error(`Lỗi DB khi cập nhật Điểm Liệt: ${error.message}`);
        }
    }
}

module.exports = TuyenSinhModel;