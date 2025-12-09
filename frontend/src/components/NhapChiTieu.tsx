import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Target, AlertTriangle, RefreshCcw, Save } from 'lucide-react'; // Import Save icon

// --- Khai báo Interface Dữ liệu (Giữ nguyên) ---
interface TruongTHPT {
  maTruong: string;
  tenTruong: string;
  chiTieuDeXuat?: number | null; 
}

interface ChiTieuData {
  soLuong: number | string;
  namHoc: string;
}

interface FormErrors {
    soLuong?: string;
    namHoc?: string;
}

// Cấu hình URL API BASE và các ENDPOINT ĐÃ XÁC NHẬN (Giữ nguyên)
const API_BASE_URL = 'http://localhost:3000/api'; 
const API_PREFIX = '/admission';
const API_GET_TRUONG = `${API_BASE_URL}${API_PREFIX}/truong/list`; 
const API_POST_CHITIEU = `${API_BASE_URL}${API_PREFIX}/chitieu`; 

export default function NhapChiTieuComponent() {
  const [truongList, setTruongList] = useState<TruongTHPT[]>([]);
  const [truongDangChon, setTruongDangChon] = useState<TruongTHPT | null>(null); 
  const [formData, setFormData] = useState<ChiTieuData>({ soLuong: '', namHoc: '' }); 
  const [errors, setErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [thongBaoLuu, setThongBaoLuu] = useState<string | null>(null);

  // --- Tải danh sách Trường THPT ---
  useEffect(() => {
    const fetchTruongList = async () => {
      try {
        setLoading(true);
        const response = await axios.get(API_GET_TRUONG); 
        setTruongList(response.data);
      } catch (err) {
        setError("Không thể tải danh sách trường THPT. Vui lòng kiểm tra server backend và endpoint GET.");
      } finally {
        setLoading(false);
      }
    };
    fetchTruongList();
  }, []);

  // --- Xử lý chọn Trường THPT ---
  const handleSelectTruong = (maTruong: string) => {
    const selectedTruong = truongList.find(t => t.maTruong === maTruong);
    setTruongDangChon(selectedTruong || null);
    
    if (selectedTruong) {
        setFormData(prev => ({ 
            ...prev, 
            soLuong: selectedTruong.chiTieuDeXuat ?? '',
            namHoc: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`
        }));
    }
    setErrors({});
    setThongBaoLuu(null);
  };
  
  // --- Xử lý nhập Form ---
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    setErrors(prev => ({ ...prev, [name]: undefined }));
    setThongBaoLuu(null);
  };

  // --- Hàm Kiểm tra tính hợp lệ của dữ liệu ---
  const validateForm = (data: ChiTieuData): FormErrors => {
    const newErrors: FormErrors = {};
    
    const soLuong = Number(data.soLuong);
    if (isNaN(soLuong) || soLuong <= 0) {
      newErrors.soLuong = "Số lượng chỉ tiêu phải là số nguyên dương (> 0).";
    }

    const namHocPattern = /^\d{4}-\d{4}$/;
    if (!namHocPattern.test(data.namHoc)) {
      newErrors.namHoc = "Năm học không đúng định dạng (VD: 2024-2025).";
    }

    return newErrors;
  };

  // --- Xử lý Lưu Chỉ Tiêu ---
  const handleSave = async () => {
    setLoading(true);
    setError(null);
    setThongBaoLuu(null);
    
    const formErrors = validateForm(formData);
    
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors);
      setThongBaoLuu("Dữ liệu không hợp lệ. Vui lòng kiểm tra lại form.");
      setLoading(false);
      return;
    }

    if (!truongDangChon) {
        setThongBaoLuu("Vui lòng chọn Trường THPT trước khi lưu.");
        setLoading(false);
        return;
    }

    try {
      const dataToSubmit = {
        maTruong: truongDangChon.maTruong,
        soLuong: Number(formData.soLuong),
        namHoc: formData.namHoc,
      };
      
      await axios.post(API_POST_CHITIEU, dataToSubmit);
      
      setThongBaoLuu("Lưu chỉ tiêu thành công!");
      
    } catch (err: any) {
      console.error("Lỗi kết nối hoặc lỗi server:", err);
      const errorMessage = err.response?.data?.message || "Không thể lưu dữ liệu (Lỗi kết nối server).";
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // --- Hàm Đặt lại Form ---
  const handleReset = () => {
    setTruongDangChon(null);
    setFormData({ soLuong: '', namHoc: '' });
    setErrors({});
    setError(null);
    setThongBaoLuu(null);
  };
  
  // Hàm trợ giúp để xử lý định dạng số an toàn
  const formatChiTieu = (chiTieu: number | null | undefined): string => {
    if (chiTieu == null || chiTieu === undefined || isNaN(Number(chiTieu))) {
        return 'N/A'; 
    }
    return Number(chiTieu).toLocaleString();
  };


  return (
    // Đặt container chính giữa màn hình với nền xám nhẹ
    <div className="space-y-6 p-6 min-h-screen bg-gray-100 flex items-center justify-center">
      {/* Khung Card chính: max-w-2xl, đổ bóng nhẹ, bo góc lớn, border-none */}
      <Card className="w-full max-w-2xl shadow-xl rounded-xl border-none">
        {/* HEADER VỚI GRADIENT MÀU TÍM/XANH */}
        {/* Tăng padding, bo góc, flex-col để tiêu đề và mô tả nằm trên 2 dòng, căn giữa theo trục ngang */}
        <CardHeader className="bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-t-xl py-6 px-6 flex flex-col items-start justify-center"> 
          {/* TIÊU ĐỀ CHÍNH */}
          {/* Text lớn, đậm, thêm icon và căn trái */}
          <div className="flex items-center mb-1"> {/* Wrapper cho icon và title */}
            <div className="bg-white rounded-full p-2 mr-3"> {/* Nền trắng hình tròn cho icon */}
                <Target className="h-5 w-5 text-purple-600" /> {/* Icon màu tím */}
            </div>
            <CardTitle className="text-xl font-bold">
              Nhập chỉ tiêu tuyển sinh
            </CardTitle>
          </div>
          {/* MÔ TẢ: Text nhỏ hơn, màu nhạt hơn, căn trái, không quá đậm để làm nền cho tiêu đề chính */}
          <CardDescription className="text-gray-100 text-sm font-normal pl-10"> {/* pl-10 để căn chỉnh với tiêu đề */}
            Nhập thông tin chỉ tiêu tuyển sinh cho các trường THPT
          </CardDescription>
        </CardHeader>
        
        {/* CARD CONTENT */}
        {/* Padding lớn hơn cho nội dung, loại bỏ space-y-6 thay bằng margin-bottom cho từng div */}
        <CardContent className="p-6"> 
          {error && (
            // Thông báo lỗi: nền đỏ nhạt, text đỏ đậm, icon cảnh báo, bo tròn và đổ bóng nhẹ
            <div className="p-3 rounded-md bg-red-50 text-red-700 flex items-center text-sm shadow-sm mb-4">
              <AlertTriangle className="h-4 w-4 mr-2" /> {error}
            </div>
          )}
          {thongBaoLuu && (
            // Thông báo thành công/lỗi: nền xanh/đỏ nhạt, text xanh/đỏ đậm, icon cảnh báo, bo tròn và đổ bóng nhẹ
            <div className={`p-3 rounded-md flex items-center text-sm shadow-sm mb-4 ${thongBaoLuu.includes('thành công') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
              <AlertTriangle className="h-4 w-4 mr-2" /> {thongBaoLuu}
            </div>
          )}

          {/* TRƯỜNG THPT */}
          <div className="mb-5"> {/* Tăng khoảng cách dưới */}
            {/* Label với font-medium, màu xám đậm */}
            <label htmlFor="truongTHPT" className="block text-sm font-medium text-gray-700 mb-1">Trường THPT <span className="text-red-500">*</span></label>
            <Select onValueChange={handleSelectTruong} disabled={loading || truongList.length === 0} value={truongDangChon?.maTruong || ''}>
              
              <SelectTrigger id="truongTHPT" className="w-full h-10 px-3 py-2 border border-gray-300 rounded-md shadow-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-gray-400 focus:border-gray-400 transition-all">
                <SelectValue placeholder={truongList.length > 0 ? "Chọn trường THPT..." : "Đang tải danh sách trường..."} />
              </SelectTrigger>
              {/* Nội dung select item vẫn giữ nguyên */}
              <SelectContent>
                {truongList.map(truong => (
                  <SelectItem key={truong.maTruong} value={truong.maTruong}>
                    {truong.tenTruong}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          
          {/* SỐ LƯỢNG CHỈ TIÊU */}
          <div className="mb-5"> 
           
            <label htmlFor="soLuong" className="block text-sm font-medium text-gray-700 mb-1">Số lượng chỉ tiêu <span className="text-red-500">*</span></label>
            <Input 
        
              type="number" 
              id="soLuong"
              name="soLuong" 
              placeholder="Nhập số lượng học sinh..." 
              value={formData.soLuong} 
              onChange={handleInputChange} 
              className={`h-10 px-3 py-2 border border-gray-300 rounded-md shadow-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-gray-400 focus:border-gray-400 transition-all ${errors.soLuong ? "border-red-500 ring-red-500" : ""}`}
            />
            
            {truongDangChon && (
                <p className="text-xs text-gray-500 mt-2">
                    Số lượng học sinh dự kiến tuyển sinh: {formatChiTieu(truongDangChon.chiTieuDeXuat)}
                </p> 
            )}
            {errors.soLuong && <p className="text-red-500 text-xs mt-1">{errors.soLuong}</p>}
          </div>

          {/* NĂM HỌC */}
          <div className="mb-5"> {/* Tăng khoảng cách dưới */}
            {/* Label với font-medium, màu xám đậm */}
            <label htmlFor="namHoc" className="block text-sm font-medium text-gray-700 mb-1">Năm học <span className="text-red-500">*</span></label>
            <Input 
              // Input có chiều cao chuẩn, viền mềm mại, hiệu ứng focus
              type="text" 
              id="namHoc"
              name="namHoc" 
              placeholder="YYYY-YYYY (ví dụ: 2024-2025)" 
              value={formData.namHoc} 
              onChange={handleInputChange} 
              className={`h-10 px-3 py-2 border border-gray-300 rounded-md shadow-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-gray-400 focus:border-gray-400 transition-all ${errors.namHoc ? "border-red-500 ring-red-500" : ""}`}
            />
            {/* Hướng dẫn định dạng: text xám nhạt */}
            <p className="text-xs text-gray-500 mt-2">Định dạng: YYYY-YYYY (ví dụ: 2024-2025)</p>
            {errors.namHoc && <p className="text-red-500 text-xs mt-1">{errors.namHoc}</p>}
          </div>
        </CardContent>
        
        {/* FOOTER VỚI NÚT LƯU VÀ ĐẶT LẠI */}
        {/* Padding lớn hơn, các nút cách đều, background trắng */}
        <CardFooter className="flex justify-end space-x-3 p-6 pt-0 bg-white rounded-b-xl">
          <Button 
            
            variant="outline" 
            onClick={handleReset} 
            disabled={loading}
            className="text-gray-600 border-gray-300 bg-gray-50 hover:bg-gray-100 px-4 py-2 rounded-md transition-colors text-sm font-medium flex items-center shadow-sm"
          >
            <RefreshCcw className="mr-2 h-4 w-4" /> Đặt lại
          </Button>
          <Button 
            
            onClick={handleSave} 
            disabled={loading || !truongDangChon}
            className="bg-gray-700 hover:bg-gray-800 text-white px-4 py-2 rounded-md transition-colors shadow-sm text-sm font-medium flex items-center"
          >
            {loading ? (
              <>
                <RefreshCcw className="mr-2 h-4 w-4 animate-spin" /> Đang Lưu...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" /> {/* Sử dụng Save icon từ lucide-react */}
                Lưu
              </>
            )}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}