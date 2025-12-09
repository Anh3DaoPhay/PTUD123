import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { RefreshCcw, DoorOpen, Calendar, Users, AlertTriangle, ArrowLeft, Save, CheckCircle, Upload } from 'lucide-react';

const cn = (...classes: (string | boolean | undefined)[]) => classes.filter(Boolean).join(' ');

// --- Cấu hình API và Thông tin chung ---
const API_BASE_URL = 'http://localhost:3000/api'; 
const API_PREFIX = '/admission';
const API_GET_ROOMS = `${API_BASE_URL}${API_PREFIX}/rooms`; 
const API_GET_CANDIDATES = `${API_BASE_URL}${API_PREFIX}/candidates-by-room`;
const API_POST_SCORE = `${API_BASE_URL}${API_PREFIX}/diemthi`; 
const NAM_HOC_HIEN_TAI = '2025-2026'; 

// --- Khai báo Interface Dữ liệu ---

interface PhongThi {
    maPhongThi: string;
    tenPhongThi: string;
    maTruong: string;
    // Xóa các trường này khỏi interface nếu bạn không mong đợi chúng từ API và không cần dùng chúng
    ngayThi: string; 
    soLuongThiSinh: number; 
}

interface MonHoc {
    tenMon: 'Toán' | 'Văn' | 'Anh';
    diemDaNhap: number | null; // Điểm đã có từ DB
    tenTruongDb: 'diemToan' | 'diemVan' | 'diemAnh';
    diemHienTai: number | string; // Điểm đang được nhập trên form
}

interface ThiSinh {
    maThiSinh: string;
    hoTen: string;
    maTruongDangKy: string; 
    monCanNhap: MonHoc[];
    status: 'pending' | 'saving' | 'success' | 'failure';
    message: string;
}

interface ThongTinPhongThi {
    namHoc: string;
    maPhongThi: string;
    tenPhongThi: string;
    ngayThi: string;
}


// --- Hàm kiểm tra điểm hợp lệ (0-10, là số) ---
const validateScore = (score: number | string): boolean => {
    const num = parseFloat(String(score));
    if (String(score).trim() === '') return true; // Cho phép giá trị rỗng
    return !isNaN(num) && num >= 0 && num <= 10;
};


// ------------------------------------------------------------------------------------------------
// ------------------------------ Màn hình Nhập Điểm Chi Tiết (Inner Component) --------------------
// ------------------------------------------------------------------------------------------------

interface ChiTietProps {
    thongTinPhongThi: ThongTinPhongThi;
    onGoBack: () => void;
}

const ChiTietPhongThi = ({ thongTinPhongThi, onGoBack }: ChiTietProps) => {
    const [candidates, setCandidates] = useState<ThiSinh[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [lastSaveSummary, setLastSaveSummary] = useState<string | null>(null);

    const { maPhongThi, namHoc, tenPhongThi, ngayThi } = thongTinPhongThi;

    // --- Tải danh sách Thí sinh ---
    const fetchCandidates = useCallback(async () => {
        setLoading(true);
        setError(null);
        setLastSaveSummary(null);
        try {
            const response = await axios.get(API_GET_CANDIDATES, {
                params: {
                    maPhongThi: maPhongThi,
                    namHoc: namHoc
                }
            });

            const mappedCandidates: ThiSinh[] = response.data.map((c: any) => ({
                ...c,
                monCanNhap: c.monCanNhap.map((m: any) => ({
                    ...m,
                    diemHienTai: m.diemDaNhap !== null ? String(m.diemDaNhap) : '',
                })),
                status: 'pending' as const,
                message: '',
            }));

            setCandidates(mappedCandidates);

        } catch (err: any) {
            console.error("Lỗi khi tải danh sách thí sinh:", err);
            setError(err.response?.data?.message || "Không thể tải danh sách thí sinh. Vui lòng kiểm tra tham số API và server.");
            setCandidates([]); 
        } finally {
            setLoading(false);
        }
    }, [maPhongThi, namHoc]);

    useEffect(() => {
        fetchCandidates();
    }, [fetchCandidates]);

    // --- Xử lý nhập điểm ---
    const handleScoreChange = (maThiSinh: string, tenTruongDb: string, value: string) => {
        setCandidates(prev => prev.map(candidate => {
            if (candidate.maThiSinh === maThiSinh) {
                return {
                    ...candidate,
                    monCanNhap: candidate.monCanNhap.map(mon => {
                        if (mon.tenTruongDb === tenTruongDb) {
                            return { ...mon, diemHienTai: value };
                        }
                        return mon;
                    }),
                    status: 'pending',
                    message: '', 
                };
            }
            return candidate;
        }));
        setLastSaveSummary(null);
    };

    // --- Xử lý Lưu Điểm (POST API) ---
    const handleSaveScores = async () => {
        setIsSaving(true);
        setError(null);
        setLastSaveSummary(null);
        
        // 1. Chuẩn bị dữ liệu gửi lên
        const dataToSubmit = candidates.map(c => {
            const diemMap = c.monCanNhap.reduce((acc, mon) => {
                let score = String(mon.diemHienTai).trim() === '' ? null : parseFloat(String(mon.diemHienTai));
                
                if (score !== null && (isNaN(score) || score < 0 || score > 10)) {
                    throw new Error(`Điểm của thí sinh ${c.maThiSinh} không hợp lệ (0-10).`);
                }
                acc[mon.tenTruongDb] = score;
                return acc;
            }, {} as { [key: string]: number | null });

            return {
                maThiSinh: c.maThiSinh,
                maTruong: c.maTruongDangKy,
                namHoc: namHoc,
                diemToan: diemMap.diemToan, 
                diemVan: diemMap.diemVan, 
                diemAnh: diemMap.diemAnh,
            };
        }).filter(item => 
            item.diemToan !== null || item.diemVan !== null || item.diemAnh !== null
        );

        if (dataToSubmit.length === 0) {
            setLastSaveSummary("Không có điểm nào được nhập hoặc thay đổi để lưu.");
            setIsSaving(false);
            return;
        }

        try {
            const response = await axios.post(API_POST_SCORE, dataToSubmit);

            // 2. Xử lý phản hồi từ Backend (Batch Save)
            const details = response.data.details as { maThiSinh: string, status: 'SUCCESS' | 'FAILURE', message: string }[];
            const successCount = response.data.successCount;
            const failedCount = response.data.failedCount;

            // Cập nhật trạng thái của từng thí sinh
            setCandidates(prev => prev.map(c => {
                const detail = details.find(d => d.maThiSinh === c.maThiSinh);
                if (detail) {
                    const newStatus = detail.status === 'SUCCESS' ? 'success' : 'failure';
                    return {
                        ...c,
                        status: newStatus,
                        message: detail.message,
                        // Cập nhật lại diemDaNhap nếu lưu thành công
                        monCanNhap: newStatus === 'success' ? c.monCanNhap.map(mon => ({
                            ...mon,
                            diemDaNhap: parseFloat(String(mon.diemHienTai)),
                            diemHienTai: String(parseFloat(String(mon.diemHienTai)))
                        })) : c.monCanNhap
                    };
                }
                return c;
            }));

            // Đặt thông báo tổng hợp
            if (failedCount > 0) {
                 setLastSaveSummary(`LƯU HOÀN TẤT. ${successCount} thành công, ${failedCount} thất bại.`);
                 setError(`Có lỗi xảy ra khi lưu. Chi tiết: ${response.data.message}`);
            } else {
                setLastSaveSummary(`🎉 ĐÃ LƯU THÀNH CÔNG điểm cho ${successCount} thí sinh!`);
            }

        } catch (err: any) {
            console.error("Lỗi khi gửi dữ liệu điểm:", err);
            const errorMessage = err.response?.data?.message || "Không thể lưu dữ liệu (Lỗi kết nối server).";
            setError(errorMessage);
        } finally {
            setIsSaving(false);
        }
    };


    return (
        <div className="min-h-screen bg-gray-50 p-6 sm:p-10">
            {/* Header chi tiết */}
            <div className="bg-white p-4 rounded-xl shadow-lg mb-6 border-t-4 border-blue-600">
                <button 
                    onClick={onGoBack} 
                    className="flex items-center text-blue-600 hover:text-blue-800 transition-colors mb-4 text-sm font-medium"
                >
                    <ArrowLeft className="h-4 w-4 mr-2" /> Quay lại danh sách phòng thi
                </button>
                <h1 className="text-2xl font-bold text-gray-800 flex items-center mb-1">
                    <DoorOpen className="h-6 w-6 mr-3 text-blue-600" /> 
                    {tenPhongThi} 
                </h1>
                {/* HIỂN THỊ THÔNG TIN CHI TIẾT PHÒNG THI */}
                <p className="text-sm text-gray-500">
                     Mã Phòng Thi: {maPhongThi} | Năm học: {namHoc}
                </p>
            </div>

            {/* Thông báo lỗi & lưu */}
            {error && (
                <div className="p-3 rounded-md bg-red-100 text-red-700 flex items-center text-sm shadow-sm mb-4">
                    <AlertTriangle className="h-4 w-4 mr-2" /> {error}
                </div>
            )}
            {lastSaveSummary && (
                <div className={`p-3 rounded-md flex items-center text-sm shadow-sm mb-4 ${lastSaveSummary.includes('THÀNH CÔNG') ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                    {lastSaveSummary.includes('THÀNH CÔNG') ? <CheckCircle className="h-4 w-4 mr-2" /> : <AlertTriangle className="h-4 w-4 mr-2" />} 
                    <span className='font-medium'>{lastSaveSummary}</span>
                </div>
            )}

            {/* Nút lưu */}
            <div className="flex justify-end mb-4 space-x-3">
                <Button 
                    variant="outline"
                    onClick={fetchCandidates}
                    disabled={isSaving}
                    className="bg-gray-100 text-gray-600 hover:bg-gray-200"
                >
                    <RefreshCcw className={cn("mr-2 h-4 w-4", loading && "animate-spin")} /> Tải lại DS
                </Button>
                <Button 
                    onClick={handleSaveScores} 
                    disabled={isSaving || candidates.length === 0 || candidates.some(c => c.monCanNhap.some(m => !validateScore(m.diemHienTai)))}
                    className="bg-blue-600 hover:bg-blue-700 text-white shadow-lg"
                >
                    {isSaving ? (
                        <><Upload className="mr-2 h-4 w-4 animate-spin" /> Đang Lưu...</>
                    ) : (
                        <><Save className="w-4 h-4 mr-2" /> Lưu Điểm</>
                    )}
                </Button>
            </div>
            
            {/* Bảng nhập điểm */}
            <div className="bg-white rounded-xl shadow-lg overflow-x-auto">
                {loading ? (
                    <div className="p-10 text-center text-gray-500 flex items-center justify-center">
                        <RefreshCcw className="mr-2 h-5 w-5 animate-spin" /> Đang tải danh sách thí sinh...
                    </div>
                ) : candidates.length === 0 ? (
                    <TableCaption className="py-10">Không có thí sinh nào trong phòng thi này.</TableCaption>
                ) : (
                    <Table>
                        <TableHeader className="bg-gray-50 sticky top-0">
                            <TableRow>
                                <TableHead className="w-[50px] text-center">STT</TableHead>
                                <TableHead className="w-[120px]">Số báo danh</TableHead>
                                <TableHead className="min-w-[150px]">Họ và tên</TableHead>
                                {/* Cột điểm động */}
                                {candidates[0]?.monCanNhap.map(mon => (
                                    <TableHead key={mon.tenMon} className="w-[100px] text-center">{mon.tenMon}</TableHead>
                                ))}
                                <TableHead className="min-w-[120px] text-center">Trạng thái</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {candidates.map((candidate, index) => (
                                <TableRow key={candidate.maThiSinh} className={cn(
                                    candidate.status === 'success' && 'bg-green-50/50',
                                    candidate.status === 'failure' && 'bg-red-50/50',
                                    'hover:bg-gray-100 transition-colors'
                                )}>
                                    <TableCell className="font-medium text-center">{index + 1}</TableCell>
                                    <TableCell className="font-mono text-sm">{candidate.maThiSinh}</TableCell>
                                    <TableCell className="font-medium">{candidate.hoTen}</TableCell>
                                    {/* Input nhập điểm */}
                                    {candidate.monCanNhap.map(mon => (
                                        <TableCell key={`${candidate.maThiSinh}-${mon.tenMon}`} className="p-1.5">
                                            <Input
                                                type="number"
                                                min="0"
                                                max="10"
                                                step="0.01"
                                                placeholder="0-10"
                                                value={mon.diemHienTai}
                                                onChange={(e) => handleScoreChange(candidate.maThiSinh, mon.tenTruongDb, e.target.value)}
                                                className={cn(
                                                    "w-[100px] h-9 text-center text-sm",
                                                    !validateScore(mon.diemHienTai) && mon.diemHienTai.trim() !== '' ? 'border-red-500 ring-red-500' : 'border-gray-300'
                                                )}
                                                disabled={isSaving}
                                            />
                                        </TableCell>
                                    ))}
                                    {/* Cột Trạng thái */}
                                    <TableCell className="text-xs text-center">
                                        {candidate.status === 'success' && <span className="text-green-600 font-medium flex items-center justify-center"><CheckCircle className='h-3 w-3 mr-1'/> Đã Lưu</span>}
                                        {candidate.status === 'failure' && <span className="text-red-600 font-medium flex items-center justify-center" title={candidate.message}><AlertTriangle className='h-3 w-3 mr-1'/> Lỗi</span>}
                                        {candidate.status === 'saving' && <span className="text-blue-600 font-medium flex items-center justify-center"><RefreshCcw className='h-3 w-3 mr-1 animate-spin'/> Đang Lưu</span>}
                                        {candidate.status === 'pending' && <span className="text-gray-500">Chờ Lưu</span>}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                        <TableCaption className="text-right text-xs pt-4">Lưu ý: Điểm không hợp lệ (ngoài 0-10) sẽ bị từ chối bởi server.</TableCaption>
                    </Table>
                )}
            </div>
        </div>
    );
};


// ------------------------------------------------------------------------------------------------
// --------------------------------- Màn hình Chính (Main Component) ------------------------------
// ------------------------------------------------------------------------------------------------

export default function NhapDiem() {
    // 1. Quản lý trạng thái view
    const [view, setView] = useState<'rooms' | 'details'>('rooms');
    const [selectedRoom, setSelectedRoom] = useState<PhongThi | null>(null);

    // 2. State cho màn hình Room List
    const [rooms, setRooms] = useState<PhongThi[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // --- Tải danh sách Phòng Thi ---
    const fetchRooms = async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await axios.get(API_GET_ROOMS); 
            
            // Dữ liệu API thực tế: [{ maPhongThi, tenPhongThi, maTruong }]
            
            // Map data trả về với các giá trị KHÔNG TỒN TẠI (null/N/A)
            const fetchedRooms = response.data.map((room: any) => {
                // Xóa logic mockRooms
                
                return {
                    ...room,
                    // Gán giá trị mặc định sẽ không được render trong CardContent
                    ngayThi: 'N/A', 
                    soLuongThiSinh: 0,
                } as PhongThi;
            });

            setRooms(fetchedRooms);
        } catch (err: any) {
            console.error("Lỗi khi tải danh sách phòng thi:", err);
            setError(err.response?.data?.message || "Không thể tải danh sách phòng thi. Vui lòng kiểm tra server backend và endpoint GET.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchRooms();
    }, []);

    // --- Hàm xử lý chọn Phòng (đi đến màn hình chi tiết) ---
    const handleEnterRoom = (room: PhongThi) => {
        setSelectedRoom(room);
        setView('details');
    };

    // --- Dữ liệu truyền vào màn hình chi tiết ---
    const thongTinChung: ThongTinPhongThi = {
        namHoc: NAM_HOC_HIEN_TAI,
        maPhongThi: selectedRoom?.maPhongThi || '',
        tenPhongThi: selectedRoom?.tenPhongThi || '',
        ngayThi: selectedRoom?.ngayThi || '', // Lấy 'N/A' nếu không có
    };
    
    // --- Render Màn hình Chi Tiết ---
    if (view === 'details' && selectedRoom) {
        return <ChiTietPhongThi 
                    thongTinPhongThi={thongTinChung}
                    onGoBack={() => setView('rooms')}
                />;
    }

    // --- Render Giao diện Chọn Phòng Thi ---
    return (
        <div className="min-h-screen bg-gray-50 p-6 sm:p-10">
            {/* Header chính */}
            <header className="bg-blue-600 text-white p-4 rounded-lg shadow-xl mb-6">
                <h1 className="text-2xl font-bold text-center">Hệ thống Quản Lý Điểm Thi - Sở GD&ĐT</h1>
            </header>
            <div className="space-y-4">
                <h2 className="text-xl font-semibold text-gray-800">Danh sách Phòng thi</h2>
                <p className="text-sm text-gray-600">Chọn phòng thi để nhập điểm cho thí sinh</p>
                
                {/* Thông báo lỗi */}
                {error && (
                    <div className="p-3 rounded-md bg-red-100 text-red-700 flex items-center text-sm shadow-sm">
                        <AlertTriangle className="h-4 w-4 mr-2" /> {error}
                    </div>
                )}
                
                {/* Khu vực Rooms */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {loading && (
                        <div className="col-span-full flex items-center justify-center p-10 text-gray-500">
                            <RefreshCcw className="mr-2 h-5 w-5 animate-spin" /> Đang tải danh sách phòng thi...
                        </div>
                    )}

                    {!loading && rooms.length === 0 && (
                        <div className="col-span-full p-10 text-center text-gray-500 border border-dashed rounded-lg bg-white shadow-sm">
                            <DoorOpen className="h-8 w-8 mx-auto mb-3" />
                            <p>Không tìm thấy phòng thi nào.</p>
                            <Button variant="outline" onClick={fetchRooms} className="mt-3">
                                <RefreshCcw className="mr-2 h-4 w-4" /> Thử tải lại
                            </Button>
                        </div>
                    )}

                    {!loading && rooms.map((room) => (
                        <Card key={room.maPhongThi} className="shadow-lg hover:shadow-xl transition-shadow duration-300 border-t-4 border-blue-500">
                            <CardHeader className="pb-3">
                                <CardTitle className="flex items-center text-lg text-gray-800">
                                    <DoorOpen className="h-5 w-5 mr-3 text-blue-500" />
                                    {room.tenPhongThi}
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-1 text-sm text-gray-600">
                                
                                {/* HIỂN THỊ NGÀY THI (CHỈ HIỂN THỊ NẾU KHÔNG PHẢI GIÁ TRỊ MẶC ĐỊNH 'N/A') */}
                                {room.ngayThi && room.ngayThi !== 'N/A' && (
                                    <p className="flex items-center">
                                        <Calendar className="h-4 w-4 mr-2 text-gray-400" /> 
                                        **{room.ngayThi}**
                                    </p>
                                )}
                                
                                {/* HIỂN THỊ SỐ THÍ SINH (CHỈ HIỂN THỊ NẾU KHÔNG PHẢI GIÁ TRỊ MẶC ĐỊNH 0) */}
                                {room.soLuongThiSinh > 0 && (
                                    <p className="flex items-center">
                                        <Users className="h-4 w-4 mr-2 text-gray-400" /> 
                                        **{room.soLuongThiSinh}** thí sinh
                                    </p>
                                )}
                            </CardContent>
                            <CardFooter className="pt-4 flex justify-end">
                                <Button 
                                    onClick={() => handleEnterRoom(room)}
                                    className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-sm font-medium shadow-md"
                                >
                                    Nhập điểm
                                </Button>
                            </CardFooter>
                        </Card>
                    ))}
                </div>
            </div>
        </div>
    );
}