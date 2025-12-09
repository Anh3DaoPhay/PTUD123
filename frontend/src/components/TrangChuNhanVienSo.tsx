import React, { useState, useEffect } from 'react';
import { User } from '../App';
import DashboardLayout from './Header';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Badge } from './ui/badge';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { FileText, TrendingUp, Users, CheckCircle, Building2, FileEdit, UserPlus, Target, Home, Calendar, BookOpen } from 'lucide-react';

// Giữ lại imports gốc (TKB, Bài tập, KQHT)
import TKBHS from "./LapThoiKhoaBieu";
import BaiTapHS from "./LamBaiTap";
import KQHocTap from "./KQHocTap";

// BỔ SUNG IMPORTS cho 3 chức năng mới
import NhapDiemComponent from "./NhapDiem";
import NhapChiTieuComponent from "./NhapChiTieu";
import XetTuyenComponent from "./XetTuyen";


interface StudentDashboardProps {
  user: User;
  onLogout: () => void;
}

// ĐỔI TÊN COMPONENT (từ StudentDashboard sang TrangChuNhanVienSo)
export default function TrangChuNhanVienSo({ user, onLogout }: StudentDashboardProps) { 
  const [activeTab, setActiveTab] = useState(() => {
    // THAY ĐỔI KEY LOCAL STORAGE
    // Sử dụng key mới ("staffActiveTab") để tránh xung đột với tài khoản học sinh
    return localStorage.getItem("staffActiveTab") || "schedule"; 
  });

  useEffect(() => {
    // THAY ĐỔI KEY LOCAL STORAGE
    localStorage.setItem("staffActiveTab", activeTab); 
  }, [activeTab]);

  // BỔ SUNG 3 MỤC MỚI VÀO menuItems
  const menuItems = [
    // 3 Chức năng gốc (được giữ lại)
    { id: "schedule", name: "Thời khóa biểu", icon: Calendar },
    { id: "grades", name: "Kết quả học tập", icon: BookOpen },
    { id: "homework", name: "Bài tập", icon: FileText },
    
    // --- 3 CHỨC NĂNG CỦA NHÂN VIÊN SỞ ---
    { id: "enter_grades", name: "Nhập điểm thi", icon: FileEdit }, // Dùng FileEdit
    { id: "enter_targets", name: "Nhập chỉ tiêu", icon: Target }, // Dùng Target
    { id: "admissions", name: "Xét tuyển", icon: UserPlus }, // Dùng UserPlus
  ];

  const renderContent = () => {
    switch (activeTab) {
      // 3 Case gốc
      case "schedule":
        return <TKBHS />;
      case "homework":
        return <BaiTapHS />;
      case "grades":
        return <KQHocTap />;
        
      // --- 3 CASE BỔ SUNG ---
      case "enter_grades":
        return <NhapDiemComponent />;
      case "enter_targets":
        return <NhapChiTieuComponent />;
      case "admissions":
        return <XetTuyenComponent />;
        
      default:
        return <TKBHS />;
    }
  };

  const sidebar = (
    <nav className="space-y-2">
      {menuItems.map((item) => (
        <Button
          key={item.id}
          variant={activeTab === item.id ? "default" : "ghost"}
          className="w-full justify-start"
          onClick={() => setActiveTab(item.id)}
        >
          <item.icon size={18} className="mr-2" />
          {item.name}
        </Button>
      ))}
    </nav>
  );

  return (
    <DashboardLayout user={user} onLogout={onLogout} sidebar={sidebar}>
      {renderContent()}
    </DashboardLayout>
  );
}