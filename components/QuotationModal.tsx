import React, { useState } from 'react';
import { QuotationData } from '../types';
import { FileText, FileSpreadsheet, X, Globe } from 'lucide-react';

interface QuotationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (data: QuotationData, format: 'pdf' | 'docx') => void;
}

const DEFAULT_NOTE_EN = `1. Price Validity: 30 days from the date of quotation.
2. Payment Term: Annually in advance.
3. Payment Method: 100% within 30 days after invoice date.
4. Prices exclude VAT (10%) unless otherwise stated.
5. Service Level Agreement (SLA) as per Cloudflare Enterprise Standard terms.
6. This quotation is subject to FPT Telecom standard terms of business.
7. The service will be activated upon receipt of Purchase Order or signed Contract.`;

const DEFAULT_NOTE_VI = `1. Hiệu lực báo giá: 30 ngày kể từ ngày báo giá.
2. Điều khoản thanh toán: Thanh toán trước hàng năm.
3. Phương thức thanh toán: 100% trong vòng 30 ngày sau khi xuất hóa đơn.
4. Giá chưa bao gồm VAT (10%) trừ khi có ghi chú khác.
5. Cam kết chất lượng dịch vụ (SLA) theo tiêu chuẩn Cloudflare Enterprise.
6. Báo giá này tuân thủ các điều khoản kinh doanh tiêu chuẩn của FPT Telecom.
7. Dịch vụ sẽ được kích hoạt khi nhận được Đơn đặt hàng (PO) hoặc Hợp đồng đã ký.`;

export const QuotationModal: React.FC<QuotationModalProps> = ({ isOpen, onClose, onExport }) => {
  const [data, setData] = useState<QuotationData>({
    customerName: '',
    customerAddress: '',
    salesName: '',
    salesEmail: '',
    note: DEFAULT_NOTE_VI,
    language: 'vi'
  });

  const handleLanguageChange = (lang: 'en' | 'vi') => {
    setData(prev => ({
      ...prev,
      language: lang,
      note: lang === 'vi' ? DEFAULT_NOTE_VI : DEFAULT_NOTE_EN
    }));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl overflow-hidden">
        <div className="bg-orange-600 px-6 py-4 flex justify-between items-center text-white">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <FileText size={20} /> Export Formal Quotation
          </h2>
          <button onClick={onClose} className="hover:bg-orange-700 p-1 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>
        
        <div className="p-6 space-y-4">
          {/* Language Selection */}
          <div className="flex justify-end mb-2">
            <div className="flex items-center gap-2 bg-gray-100 p-1 rounded-lg">
               <div className="px-2 text-xs text-gray-500 font-medium flex items-center gap-1">
                 <Globe size={12} /> Language
               </div>
               <button 
                 onClick={() => handleLanguageChange('vi')}
                 className={`px-3 py-1 text-xs font-semibold rounded ${data.language === 'vi' ? 'bg-white shadow text-orange-600' : 'text-gray-500 hover:text-gray-700'}`}
               >
                 Tiếng Việt
               </button>
               <button 
                 onClick={() => handleLanguageChange('en')}
                 className={`px-3 py-1 text-xs font-semibold rounded ${data.language === 'en' ? 'bg-white shadow text-orange-600' : 'text-gray-500 hover:text-gray-700'}`}
               >
                 English
               </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Customer Name</label>
              <input 
                type="text" 
                value={data.customerName}
                onChange={e => setData({...data, customerName: e.target.value})}
                placeholder="Company ABC"
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-orange-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Sales Rep Name</label>
              <input 
                type="text" 
                value={data.salesName}
                onChange={e => setData({...data, salesName: e.target.value})}
                placeholder="Nguyen Van A"
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-orange-500 outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Customer Address</label>
              <input 
                type="text" 
                value={data.customerAddress}
                onChange={e => setData({...data, customerAddress: e.target.value})}
                placeholder="123 Street, District 1, HCMC"
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-orange-500 outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Sales Email</label>
              <input 
                type="email" 
                value={data.salesEmail}
                onChange={e => setData({...data, salesEmail: e.target.value})}
                placeholder="sales@fis.com.vn"
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-orange-500 outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Quotation Notes / Terms</label>
              <textarea 
                rows={7}
                value={data.note}
                onChange={e => setData({...data, note: e.target.value})}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-xs font-mono focus:ring-2 focus:ring-orange-500 outline-none"
              />
            </div>
          </div>
        </div>

        <div className="bg-gray-50 px-6 py-4 flex justify-end gap-3 border-t border-gray-100">
          <button 
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800"
          >
            Cancel
          </button>
          <button 
            onClick={() => onExport(data, 'docx')}
            disabled={!data.customerName || !data.salesName}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
             <FileText size={16} /> Export DOCX
          </button>
          <button 
            onClick={() => onExport(data, 'pdf')}
            disabled={!data.customerName || !data.salesName}
            className="px-4 py-2 bg-orange-600 text-white rounded-lg text-sm font-medium hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
             <FileText size={16} /> Export PDF
          </button>
        </div>
      </div>
    </div>
  );
};