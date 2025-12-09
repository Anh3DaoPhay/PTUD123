import React, { useState, useEffect, useCallback, useMemo } from 'react';
// ĐÃ CẬP NHẬT ICON: Users (cho Đã đủ điều kiện) và UserCheck (cho Trúng tuyển)
import { RefreshCcw, Target, Users, UserCheck, XCircle, CheckCircle } from 'lucide-react'; 

// =================================================================
// 1. KHAI BÁO CÁC INTERFACE (TYPES)
// =================================================================

const CURRENT_SCHOOL_YEAR = '2025-2026';
const API_BASE_URL = 'http://localhost:3000/api/admission';

export interface School {
    maTruong: string;
    tenTruong: string;
}

export interface AdmissionResultDetail {
    maThiSinh: string;
    hoTen: string;
    diemToan: number;
    diemVan: number;
    diemAnh: number;
    tongDiem: number;
    trangThai: string; // Ví dụ: "Trúng tuyển NV1", "Không trúng tuyển (Điểm liệt)"
    nguyenvongXetTuyen: string; 
}

export interface InitialAdmissionData {
    chiTieu: number;
    diemChuan: number;
    soDangKy: number;
    soTrungTuyen: number; 
    ketQuaChiTiet: AdmissionResultDetail[];
}

export interface GlobalAdmissionResponse {
    message: string;
    resultsSummary: {
        maTruong: string;
        nv: number;
        soTrungTuyen: number;
        diemChuan: number;
    }[];
    // ĐÃ FIX LỖI CÚ PHÁP: Xóa khoảng trắng trong tên thuộc tính
    ketQuaTuyểnSinhChiTiết: { 
        maTruong: string;
        ketQua: AdmissionResultDetail[];
    }[];
}

interface AdmittedSummary {
    quota: number;
    minScore: number;
    registered: number;
    admittedCount: number;
    failedCount: number;
    results: AdmissionResultDetail[];
}


// =================================================================
// 2. LOGIC GỌI API (SERVICE LAYER)
// =================================================================

const getSchools = async (): Promise<School[]> => {
    const response = await fetch(`${API_BASE_URL}/truong/list`);
    if (!response.ok) {
        throw new Error('Không thể tải danh sách trường.');
    }
    return response.json();
};

const getSchoolInitialData = async (maTruong: string): Promise<InitialAdmissionData> => {
    const response = await fetch(`${API_BASE_URL}/initial-data?maTruong=${maTruong}&namHoc=${CURRENT_SCHOOL_YEAR}`);
    
    if (!response.ok) {
        try {
            const errorData = await response.json();
            throw new Error(`Tải dữ liệu trường thất bại. (${errorData.message})`);
        } catch {
             throw new Error('Tải dữ liệu trường thất bại. (Lỗi kết nối hoặc API initial-data không hợp lệ)');
        }
    }

    return response.json();
};

const runGlobalAdmissions = async (maTruong: string): Promise<GlobalAdmissionResponse> => {
    const response = await fetch(`${API_BASE_URL}/admissions/runGlobal`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
            maTruong: maTruong, 
            namHoc: CURRENT_SCHOOL_YEAR 
        }),
    });

    const data: GlobalAdmissionResponse = await response.json();

    if (!response.ok) {
        throw new Error(data.message || 'Lỗi không xác định khi chạy xét tuyển.');
    }

    return data;
};


// =================================================================
// 3. COMPONENT CHÍNH
// =================================================================

const calculateSummary = (results: AdmissionResultDetail[], registered: number) => {
    const admittedCount = results.filter(r => r.trangThai.includes('Trúng tuyển NV')).length;
    
    const finalRegistered = registered > 0 ? registered : results.length;
    const finalFailedCount = finalRegistered - admittedCount;

    return {
        admittedCount: admittedCount,
        failedCount: finalFailedCount,
    };
}


const XetTuyen: React.FC = () => {
    const [schools, setSchools] = useState<School[]>([]);
    const [selectedSchoolMa, setSelectedSchoolMa] = useState<string>('');
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string>('');
    const [successMessage, setSuccessMessage] = useState<string>('');

    const [admittedSummary, setAdmittedSummary] = useState<AdmittedSummary>({
        quota: 0,
        minScore: 0,
        registered: 0,
        admittedCount: 0,
        failedCount: 0,
        results: [],
    });

    // 1. Tải danh sách trường
    useEffect(() => {
        const loadSchools = async () => {
            try {
                setLoading(true);
                const schoolList = await getSchools();
                setSchools(schoolList);
            } catch (err) {
                setError("Không thể tải danh sách trường THPT.");
            } finally {
                setLoading(false);
            }
        };
        loadSchools();
    }, []);

    // 2. Tải dữ liệu ban đầu/sau xét tuyển
    const loadSchoolData = useCallback(async (maTruong: string) => {
        if (!maTruong) {
            setAdmittedSummary({ quota: 0, minScore: 0, registered: 0, admittedCount: 0, failedCount: 0, results: [] });
            return;
        }

        try {
            setLoading(true);
            setError('');
            setSuccessMessage('');
            
            const data = await getSchoolInitialData(maTruong);
            
            const initialRegistered = data.soDangKy || 0;
            const results = data.ketQuaChiTiet || [];

            const { admittedCount, failedCount } = calculateSummary(results, initialRegistered);

            setAdmittedSummary({
                quota: data.chiTieu || 0,
                minScore: data.diemChuan || 0,
                registered: initialRegistered,
                admittedCount: admittedCount, 
                failedCount: failedCount,     
                results: results,
            });
            
        } catch (err) {
            const errorMessage = (err as Error).message;
            setError(`Lỗi: ${errorMessage}`);
            setAdmittedSummary(prev => ({ ...prev, quota: 0, minScore: 0, registered: 0, admittedCount: 0, failedCount: 0, results: [] }));
        } finally {
            setLoading(false);
        }
    }, []);

    // 3. Xử lý nút XÉT TUYỂN
    const handleAdmit = async () => {
        if (!selectedSchoolMa) {
            setError('Vui lòng chọn trường để xét tuyển.');
            return;
        }
        
        try {
            setLoading(true);
            setError('');
            setSuccessMessage('');

            const result = await runGlobalAdmissions(selectedSchoolMa);
            
            if (result.message.includes('HOÀN TẤT')) {
                const summary = result.resultsSummary.filter(s => s.maTruong === selectedSchoolMa);
                const finalSummary = summary[summary.length - 1] || { diemChuan: 0, soTrungTuyen: 0 }; 
                const finalResultSchool = result.ketQuaTuyểnSinhChiTiết.find(r => r.maTruong === selectedSchoolMa);
                
                const initialRegistered = admittedSummary.registered; 
                const finalResults = finalResultSchool?.ketQua || [];

                const { admittedCount: admitted, failedCount } = calculateSummary(finalResults, initialRegistered);
                
                // Lấy điểm chuẩn từ API hoặc tính toán lại
                let diemChuan = finalSummary.diemChuan; 

                // === LOGIC TÍNH TOÁN ĐIỂM CHUẨN CHÍNH XÁC TỪ FRONTEND ===
                const admittedCandidates = finalResults
                    .filter(r => r.trangThai.includes('Trúng tuyển NV'))
                    .map(r => r.tongDiem); 

                if (admittedCandidates.length > 0) {
                    const minAdmittedScore = Math.min(...admittedCandidates);
                    // Ưu tiên điểm tính toán nếu API trả về 0 (hoặc điểm tính toán thấp hơn)
                    if (diemChuan === 0 || diemChuan > minAdmittedScore) {
                        diemChuan = minAdmittedScore;
                    }
                } else {
                    // Nếu không ai trúng tuyển, điểm chuẩn là 0 (hoặc giá trị từ API nếu có)
                    diemChuan = finalSummary.diemChuan; 
                }
                // === KẾT THÚC LOGIC TÍNH TOÁN ĐIỂM CHUẨN ===

                setAdmittedSummary(prev => ({
                    ...prev,
                    minScore: diemChuan,
                    admittedCount: admitted, 
                    failedCount: failedCount,
                    results: finalResults,
                }));

                if (admitted === admittedSummary.quota && admittedSummary.quota > 0) {
                    setSuccessMessage(`Xét tuyển thành công! Đã xét tuyển ${admitted}/${admittedSummary.quota} học sinh.`);
                } else if (admitted > 0) {
                    setSuccessMessage(`Xét tuyển thành công! Điểm chuẩn: ${diemChuan} điểm.`);
                } else {
                    // Cập nhật lại thông báo để hiển thị điểm chuẩn chính xác
                    setSuccessMessage(`Quy trình xét tuyển đã hoàn tất. Điểm chuẩn: ${diemChuan} điểm.`); 
                }
            } else {
                setError(result.message || "Lỗi không xác định khi xét tuyển.");
            }
        } catch (err) {
            const errorMessage = (err as Error).message;
            setError(`Lỗi xét tuyển: ${errorMessage}`);
        } finally {
            setLoading(false);
        }
    };
    
    // --- PHẦN HIỂN THỊ ---
    const handleSchoolChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
        const maTruong = event.target.value;
        setSelectedSchoolMa(maTruong);
        loadSchoolData(maTruong);
    };

    const selectedSchool = schools.find(s => s.maTruong === selectedSchoolMa);
    
    // Sắp xếp: Trúng tuyển trước, Không trúng tuyển sau
    const sortedResults = useMemo(() => {
        const admitted = admittedSummary.results.filter(r => r.trangThai.includes('Trúng tuyển NV'));
        const failed = admittedSummary.results.filter(r => !r.trangThai.includes('Trúng tuyển NV'));
        
        const sortedAdmitted = admitted.sort((a,b) => b.tongDiem - a.tongDiem);
        const sortedFailed = failed.sort((a,b) => b.tongDiem - a.tongDiem);
        
        return [...sortedAdmitted, ...sortedFailed];
    }, [admittedSummary.results]);


    return (
        <div className="space-y-6 p-6 min-h-screen bg-gray-100 flex items-start justify-center pt-10">
            <div className="w-full max-w-4xl"> 
                <div className="text-center mb-6">
                    <h1 className="header-title text-3xl font-bold text-blue-600 flex items-center justify-center">
                        <Target className="w-8 h-8 mr-2" /> Hệ thống Xét tuyển
                    </h1>
                    <p className="header-subtitle text-gray-500">Sở Giáo dục và Đào tạo</p>
                </div>

                {/* --- KHỐI XÉT TUYỂN CHÍNH --- */}
                <div className="section-card shadow-lg p-6 bg-white rounded-lg">
                    <h2>Xét tuyển</h2>
                    <div className="info-bar bg-blue-50 border-blue-300 border-l-4 text-sm p-3 rounded-md mb-4">
                        <p>
                            Chỉ tiêu tuyển sinh: <strong>{admittedSummary.quota} học sinh</strong> | 
                            Điểm tối thiểu: <strong>{admittedSummary.minScore} điểm</strong> | 
                            Tổng số học sinh đăng ký: <strong>{admittedSummary.registered}</strong>
                        </p>
                    </div>
                    
                    <div className="form-group mb-4">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Trường THPT *</label>
                        <select
                            className="school-select w-full p-2 border border-gray-300 rounded-md shadow-sm"
                            value={selectedSchoolMa}
                            onChange={handleSchoolChange}
                            disabled={loading || schools.length === 0}
                        >
                            <option value="">-- Chọn trường --</option>
                            {schools.map(school => (
                                <option key={school.maTruong} value={school.maTruong}>
                                    {school.tenTruong} (Chỉ tiêu: {admittedSummary.quota})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="form-group mb-6"> 
                        <label className="block text-sm font-medium text-gray-700 mb-1">Phương thức xét tuyển</label>
                        <select className="admission-method w-full p-2 border border-gray-300 rounded-md bg-gray-50" disabled>
                            <option>Theo điểm và chỉ tiêu</option>
                        </select>
                    </div>
                    
                    {/* NÚT XÉT TUYỂN */}
                    <button 
                        className={`admit-button w-full p-3 rounded-md font-semibold text-white mb-4 
                            ${loading || !selectedSchoolMa || admittedSummary.quota === 0 
                                ? 'opacity-40 cursor-not-allowed' 
                                : 'hover:bg-gray-800'}`}
                        style={{ backgroundColor: '#000000', color: '#ffffff' }}
                        onClick={handleAdmit} 
                        disabled={loading || !selectedSchoolMa || admittedSummary.quota === 0}
                    >
                        {loading ? <RefreshCcw className="w-4 h-4 mr-2 inline animate-spin" /> : 'Xét tuyển'}
                    </button>

                    {/* HIỂN THỊ THÔNG BÁO */}
                    {(successMessage || error) && (
                        <div className="mt-2 mb-4">
                            {successMessage && (
                                <div className="status-message success bg-green-100 text-green-700 border border-green-300 p-3 rounded-md flex items-center">
                                    <CheckCircle className="w-5 h-5 mr-2" /> {successMessage}
                                </div>
                            )}
                            {error && (
                                <div className="status-message error bg-red-100 text-red-700 border border-red-300 p-3 rounded-md flex items-center">
                                    <XCircle className="w-5 h-5 mr-2" /> {error}
                                </div>
                            )}
                        </div>
                    )}
                    {/* KẾT THÚC KHỐI THÔNG BÁO */}

                </div>
                
                <hr className="my-6 border-t border-gray-300"/>

                {/* --- KHỐI THẺ TỔNG HỢP (ĐÃ CẬP NHẬT ICON) --- */}
                <div className="summary-cards flex justify-between gap-4 mb-6">
                    <SummaryCard title="Chỉ tiêu" value={admittedSummary.quota} icon={Target} colorClass="bg-blue-500" />
                    <SummaryCard title="Đã đủ điều kiện" value={admittedSummary.registered} icon={Users} colorClass="bg-purple-600" /> 
                    <SummaryCard title="Trúng tuyển" value={admittedSummary.admittedCount} icon={UserCheck} colorClass="bg-green-600" />
                    <SummaryCard title="Không trúng tuyển" value={admittedSummary.failedCount} icon={XCircle} colorClass="bg-red-500" />
                </div>
                
                <hr className="my-6 border-t border-gray-300"/>


                {/* --- KHỐI KẾT QUẢ CHI TIẾT --- */}
                {selectedSchool && (
                    <div className="section-card shadow-lg p-6 bg-white rounded-lg">
                        <h2>Kết quả xét tuyển</h2>
                        <p className="text-sm text-gray-600 mb-4">Danh sách học sinh đã được xét tuyển và lưu vào cơ sở dữ liệu</p>
                        {sortedResults.length > 0 ? (
                            <div className="overflow-x-auto">
                                <table className="results-table min-w-full divide-y divide-gray-200">
                                    <thead className="bg-gray-50">
                                        <tr>
                                            <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Mã TS</th>
                                            <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Họ và tên</th>
                                            <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Toán</th>
                                            <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Văn</th>
                                            <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Anh</th>
                                            <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tổng điểm</th>
                                            <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Kết quả</th>
                                        </tr>
                                    </thead>
                                    <tbody className="bg-white divide-y divide-gray-200">
                                        {sortedResults.map((result) => (
                                            <tr 
                                                key={result.maThiSinh} 
                                                className={result.trangThai.includes('Trúng tuyển NV') ? 'bg-green-50' : 'hover:bg-gray-50'}
                                            >
                                                <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-900">{result.maThiSinh}</td>
                                                <td className="px-3 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{result.hoTen}</td>
                                                <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-700">{result.diemToan}</td>
                                                <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-700">{result.diemVan}</td>
                                                <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-700">{result.diemAnh}</td>
                                                <td className="px-3 py-3 whitespace-nowrap text-sm font-bold text-indigo-600">{result.tongDiem}</td>
                                                
                                                <td className="px-3 py-3 whitespace-nowrap">
                                                    <span className={`px-3 py-1 text-xs font-semibold rounded-full ${result.trangThai.includes('Trúng tuyển NV') ? 'bg-green-200 text-green-800' : 'bg-red-100 text-red-700'}`}>
                                                        {result.trangThai.includes('Trúng tuyển NV') ? `🟢 ${result.trangThai}` : `🔴 ${result.trangThai}`}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                             <div className="text-center py-5 text-gray-500">Chưa có kết quả xét tuyển nào được ghi nhận cho trường này.</div>
                        )}
                    </div>
                )}
                
                {!selectedSchool && (
                     <div className="section-card shadow-lg p-6 text-center text-gray-500">Vui lòng chọn trường THPT để bắt đầu quá trình xét tuyển.</div>
                )}

                <div className="text-center mt-8 text-sm text-gray-500">
                    <p>© 2025 Sở Giáo dục và Đào tạo.</p>
                </div>
            </div>
        </div>
    );
};

export default XetTuyen;


// --- COMPONENT HỖ TRỢ CHO THẺ TỔNG HỢP ---
interface SummaryCardProps {
    title: string;
    value: number;
    icon: React.ElementType;
    colorClass: string;
}

const SummaryCard: React.FC<SummaryCardProps> = ({ title, value, icon: Icon, colorClass }) => {
    return (
        <div className="flex flex-col items-center justify-center p-4 bg-white rounded-lg shadow-md flex-1 min-w-[220px]">
            <div className={`p-3 rounded-full ${colorClass} text-white mb-2`}>
                <Icon className="w-6 h-6" />
            </div>
            <p className="text-sm font-medium text-gray-500">{title}</p>
            <strong className="text-2xl font-bold text-gray-800 mt-1">{value.toLocaleString()}</strong>
        </div>
    );
};