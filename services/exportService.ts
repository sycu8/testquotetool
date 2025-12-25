import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Document, Packer, Paragraph, Table, TableCell, TableRow, WidthType, TextRun, AlignmentType, HeadingLevel, BorderStyle, PageBreak } from 'docx';
import FileSaver from 'file-saver';
import { AppState, PricingItem, QuotationData, PricingCategory } from '../types';

// Helper to handle FileSaver import differences (default vs named property)
const saveFile = (FileSaver as any).saveAs || FileSaver;

// --- Translation Setup ---
const t = (key: string, lang: 'en' | 'vi') => {
  const dict: Record<string, { en: string; vi: string }> = {
    company: { en: "FPT TELECOM JOINT STOCK COMPANY", vi: "CÔNG TY CỔ PHẦN VIỄN THÔNG FPT" },
    address1: { en: "Floor 2, FPT Tower, No. 10 Pham Van Bach Street,", vi: "Tầng 2, Tòa nhà FPT, Số 10 Phạm Văn Bạch," },
    address2: { en: "Dich Vong District, Cau Giay District, Hanoi, Vietnam", vi: "P. Dịch Vọng, Q. Cầu Giấy, Hà Nội, Việt Nam" },
    quotation: { en: "QUOTATION", vi: "BẢNG BÁO GIÁ" },
    date: { en: "Date:", vi: "Ngày:" },
    validity: { en: "Validity: 30 days", vi: "Hiệu lực: 30 ngày" },
    customer: { en: "CUSTOMER:", vi: "KHÁCH HÀNG:" },
    preparedBy: { en: "PREPARED BY:", vi: "NGƯỜI LẬP:" },
    salesRep: { en: "Sales Rep:", vi: "Phụ trách kinh doanh:" },
    yearDetailed: { en: "DETAILED COST", vi: "CHI TIẾT CHI PHÍ" },
    description: { en: "Description", vi: "Mô tả dịch vụ" },
    unit: { en: "Unit", vi: "ĐVT" },
    unitPrice: { en: "Unit Price", vi: "Đơn giá" },
    qty: { en: "Qty", vi: "SL" },
    monthly: { en: "Monthly Total", vi: "Thành tiền tháng" },
    annual: { en: "Annual Total", vi: "Thành tiền năm" },
    grandSummary: { en: "GRAND SUMMARY", vi: "TỔNG HỢP CHI PHÍ" },
    totalVATExcluded: { en: "TOTAL (VAT Excluded)", vi: "TỔNG CỘNG (Chưa VAT)" },
    grandTotal: { en: "GRAND TOTAL (VAT Excluded)", vi: "TỔNG CỘNG (Chưa VAT)" },
    period: { en: "Period", vi: "Giai đoạn" },
    totalAmount: { en: "Total Amount", vi: "Thành tiền" },
    notes: { en: "TERMS & CONDITIONS / NOTES:", vi: "GHI CHÚ / ĐIỀU KHOẢN:" },
    acceptance: { en: "Acceptance:", vi: "Xác nhận của khách hàng:" },
    forCustomer: { en: "For and on behalf of Customer:", vi: "Đại diện khách hàng:" },
    forFPT: { en: "For and on behalf of FPT Telecom:", vi: "Đại diện FPT Telecom:" },
    nameTitle: { en: "Name/Title:", vi: "Họ tên/Chức vụ:" },
    year1: { en: "YEAR 1", vi: "NĂM 1" },
    year2: { en: "YEAR 2", vi: "NĂM 2" },
    year3: { en: "YEAR 3", vi: "NĂM 3" },
    premiumSuccess: { en: "Premium Success (20%)", vi: "Dịch vụ hỗ trợ cao cấp (20%)" },
    implementation: { en: "Implementation Service", vi: "Dịch vụ triển khai" },
    onetime: { en: "(One-time)", vi: "(Một lần)" },
  };
  return dict[key]?.[lang] || key;
};

// Helper to calculate row totals for export
const getRowData = (item: PricingItem, state: AppState) => {
  const q1 = state.quantities.year1[item.id] || 0;
  const q2 = state.quantities.year2[item.id] || 0;
  const q3 = state.quantities.year3[item.id] || 0;
  
  // Logic to handle disabled child items
  const isEnabled = (year: 'year1' | 'year2' | 'year3') => {
    if (!item.associatedBaseFeeId) return true;
    const parentQty = state.quantities[year][item.associatedBaseFeeId] || 0;
    return parentQty > 0;
  };

  const discountMultiplier = 1 - (state.discountRate / 100);

  // Apply discount to each row cost
  const cost1 = isEnabled('year1') ? (q1 * item.unitPriceUSD * 12 * discountMultiplier) : 0;
  const cost2 = isEnabled('year2') ? (q2 * item.unitPriceUSD * 12 * discountMultiplier) : 0;
  const cost3 = isEnabled('year3') ? (q3 * item.unitPriceUSD * 12 * discountMultiplier) : 0;

  return { q1, cost1, q2, cost2, q3, cost3 };
};

// Helper to convert ArrayBuffer to Base64
function arrayBufferToBase64(buffer: ArrayBuffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

// Helper to load font
const loadFonts = async (doc: jsPDF) => {
  const fontUrlRegular = 'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.1.66/fonts/Roboto/Roboto-Regular.ttf';
  const fontUrlBold = 'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.1.66/fonts/Roboto/Roboto-Medium.ttf';
  
  try {
    const [regular, bold] = await Promise.all([
      fetch(fontUrlRegular).then(res => res.arrayBuffer()),
      fetch(fontUrlBold).then(res => res.arrayBuffer())
    ]);

    const filenameRegular = 'Roboto-Regular.ttf';
    const filenameBold = 'Roboto-Bold.ttf';

    doc.addFileToVFS(filenameRegular, arrayBufferToBase64(regular));
    doc.addFont(filenameRegular, 'Roboto', 'normal');

    doc.addFileToVFS(filenameBold, arrayBufferToBase64(bold));
    doc.addFont(filenameBold, 'Roboto', 'bold');

    return true;
  } catch (e) {
    console.error("Failed to load custom fonts", e);
    return false;
  }
};

export const exportToExcel = (
  state: AppState, 
  pricingItems: PricingItem[], 
  implementationFeeVND: number,
  currency: 'USD' | 'VND'
) => {
  const ws_data: any[][] = [
    ["Cloudflare Enterprise Cost Estimation"],
    ["Generated on:", new Date().toLocaleDateString()],
    // Removed Exchange Rate as requested
    ["Duration:", `${state.duration} Years`],
    [],
  ];

  // Dynamic Headers
  const headers = ["Category", "Item Name", "Unit", "Unit Price (USD)", "Year 1 Qty", "Year 1 Cost (Net)"];
  if (state.duration >= 2) headers.push("Year 2 Qty", "Year 2 Cost (Net)");
  if (state.duration >= 3) headers.push("Year 3 Qty", "Year 3 Cost (Net)");
  ws_data.push(headers);

  const rate = currency === 'VND' ? state.exchangeRate : 1;

  let totalY1 = 0;
  let totalY2 = 0;
  let totalY3 = 0;

  pricingItems.forEach(item => {
    const { q1, cost1, q2, cost2, q3, cost3 } = getRowData(item, state);
    
    // Skip items with 0 quantity across all years
    if (q1 === 0 && q2 === 0 && q3 === 0) return;

    totalY1 += cost1;
    totalY2 += cost2;
    totalY3 += cost3;

    const row = [
      item.category,
      item.name,
      item.unit,
      item.unitPriceUSD,
      q1,
      cost1 * rate
    ];

    if (state.duration >= 2) row.push(q2, cost2 * rate);
    if (state.duration >= 3) row.push(q3, cost3 * rate);

    ws_data.push(row);
  });

  // Discount Calculation REMOVED from total logic (Baked into rows)

  // Premium Success
  if (state.premiumSuccessRate > 0) {
    const ps1 = totalY1 * state.premiumSuccessRate;
    const ps2 = totalY2 * state.premiumSuccessRate;
    const ps3 = totalY3 * state.premiumSuccessRate;

    totalY1 += ps1;
    totalY2 += ps2;
    totalY3 += ps3;

    const row = ["Services", "Premium Success (20%)", "", "", "", ps1 * rate];
    if (state.duration >= 2) row.push("", ps2 * rate);
    if (state.duration >= 3) row.push("", ps3 * rate);
    ws_data.push(row);
  }

  // Calculate Monthly Totals (Pre-Implementation Fee)
  const monthlyY1 = totalY1 / 12;
  const monthlyY2 = totalY2 / 12;
  const monthlyY3 = totalY3 / 12;

  // Implementation
  if (state.includeImplementation) {
    const impFeeUSD = implementationFeeVND / state.exchangeRate;
    totalY1 += impFeeUSD;
    const row = ["Services", "Implementation Fee", "One-time", "", "1", impFeeUSD * rate];
    if (state.duration >= 2) row.push("-", 0);
    if (state.duration >= 3) row.push("-", 0);
    ws_data.push(row);
  }
  
  // Monthly Total Row
  ws_data.push([]);
  const monthlyRow = ["TOTAL", "Monthly Total (Est.)", "", "", "", monthlyY1 * rate];
  if (state.duration >= 2) monthlyRow.push("", monthlyY2 * rate);
  if (state.duration >= 3) monthlyRow.push("", monthlyY3 * rate);
  ws_data.push(monthlyRow);

  // Totals
  const totalRow = ["TOTAL", "Annual Total", "", "", "", totalY1 * rate];
  if (state.duration >= 2) totalRow.push("", totalY2 * rate);
  if (state.duration >= 3) totalRow.push("", totalY3 * rate);
  ws_data.push(totalRow);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(ws_data);
  XLSX.utils.book_append_sheet(wb, ws, "Estimate");
  XLSX.writeFile(wb, "Cloudflare_Estimate.xlsx");
};

export const generateQuotationPDF = async (
  quoteData: QuotationData,
  state: AppState,
  pricingItems: PricingItem[],
  implementationFeeVND: number,
  currency: 'USD' | 'VND'
) => {
  const doc = new jsPDF();
  const rate = state.exchangeRate;
  const lang = quoteData.language;
  const discountMultiplier = 1 - (state.discountRate / 100);

  // Custom formatter
  const fmt = (valUSD: number) => {
      if (currency === 'USD') {
        return '$' + valUSD.toLocaleString('en-US', { maximumFractionDigits: 0 });
      }
      return (valUSD * rate).toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + ' VND';
  };

  // Load fonts
  await loadFonts(doc);
  doc.setFont("Roboto", "normal");

  // --- Header Section ---
  const drawHeader = () => {
    doc.setTextColor(243, 112, 33); // FPT Orange
    doc.setFontSize(20);
    doc.text(t('company', lang), 14, 20);
    
    doc.setTextColor(80, 80, 80);
    doc.setFontSize(9);
    doc.text(t('address1', lang), 14, 26);
    doc.text(t('address2', lang), 14, 30);
    doc.text("Tel: 1900 6600 | Web: fpt.vn", 14, 34);

    doc.setDrawColor(200, 200, 200);
    doc.line(14, 38, 196, 38);
  };
  
  drawHeader();

  // --- Info Section ---
  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.text(t('quotation', lang), 14, 50);

  doc.setFontSize(10);
  doc.text(`${t('date', lang)} ${new Date().toLocaleDateString()}`, 14, 58);
  doc.text(t('validity', lang), 14, 63);
  
  // Removed Exchange Rate Line as requested

  doc.setFillColor(245, 245, 245);
  doc.rect(14, 75, 90, 40, 'F');
  doc.rect(110, 75, 86, 40, 'F');

  doc.setFont("Roboto", "bold");
  doc.text(t('customer', lang), 18, 83);
  doc.text(t('preparedBy', lang), 114, 83);
  
  doc.setFont("Roboto", "normal");
  doc.text(quoteData.customerName, 18, 90);
  const addressLines = doc.splitTextToSize(quoteData.customerAddress, 80);
  doc.text(addressLines, 18, 95);

  doc.text(quoteData.salesName, 114, 90);
  doc.text(quoteData.salesEmail, 114, 95);

  // --- Data Logic per Year ---
  const getTableRowsForYear = (year: 'year1' | 'year2' | 'year3') => {
    let subtotal = 0;
    const rows: any[] = [];
    
    pricingItems.forEach(item => {
      let q = state.quantities[year][item.id] || 0;
      if (item.associatedBaseFeeId && (state.quantities[year][item.associatedBaseFeeId] || 0) === 0) {
        q = 0;
      }

      if (q === 0) return;

      // Apply discount to row cost
      const monthlyCost = q * item.unitPriceUSD * discountMultiplier;
      const annualCost = monthlyCost * 12;
      subtotal += annualCost;

      rows.push([
        item.name,
        item.unit,
        fmt(item.unitPriceUSD), // Show list price for reference
        q,
        fmt(monthlyCost), // Show net cost
        fmt(annualCost)   // Show net cost
      ]);
    });

    // Discount Calculation REMOVED (Baked into rows)
    const netSubtotal = subtotal;

    let premiumSuccessAmt = 0;
    let implementationAmt = 0;

    // Premium Success
    if (state.premiumSuccessRate > 0) {
      premiumSuccessAmt = netSubtotal * state.premiumSuccessRate;
      rows.push([
        { content: t('premiumSuccess', lang), colSpan: 5, styles: { halign: 'left' } },
        fmt(premiumSuccessAmt)
      ]);
    }

    // Implementation (Year 1 Only)
    if (year === 'year1' && state.includeImplementation) {
      implementationAmt = implementationFeeVND / state.exchangeRate;
      rows.push([
        { content: `${t('implementation', lang)} ${t('onetime', lang)}`, colSpan: 5, styles: { halign: 'left', textColor: [0, 0, 200] } },
        fmt(implementationAmt)
      ]);
    }

    const grandTotal = netSubtotal + premiumSuccessAmt + implementationAmt;

    // Total Row
    rows.push([
      { content: `${t('totalVATExcluded', lang)} - ${t(year, lang)}`, colSpan: 5, styles: { fontStyle: 'bold', halign: 'left', fillColor: [240, 240, 240] } },
      { content: fmt(grandTotal), styles: { fontStyle: 'bold', fillColor: [240, 240, 240] } }
    ]);

    return { rows, grandTotal };
  };

  const y1Data = getTableRowsForYear('year1');
  const y2Data = getTableRowsForYear('year2');
  const y3Data = getTableRowsForYear('year3');

  // --- Draw Tables ---
  let currentY = 125;

  const colStyles = {
      0: { cellWidth: 62 }, 
      1: { cellWidth: 15 },
      2: { cellWidth: 25, halign: 'left' as const },
      3: { cellWidth: 10, halign: 'center' as const },
      4: { cellWidth: 35, halign: 'left' as const },
      5: { cellWidth: 35, halign: 'left' as const },
  };

  const tableTheme = {
      fontSize: 7,
      font: "Roboto",
      cellPadding: 2
  };

  // Year 1
  doc.setFontSize(12);
  doc.setFont("Roboto", "bold");
  doc.text(`${t('year1', lang)} ${t('yearDetailed', lang)}`, 14, currentY);
  
  autoTable(doc, {
    startY: currentY + 4,
    head: [[t('description', lang), t('unit', lang), t('unitPrice', lang), t('qty', lang), t('monthly', lang), t('annual', lang)]],
    body: y1Data.rows,
    theme: 'grid',
    headStyles: { fillColor: [243, 112, 33], textColor: 255, font: "Roboto", fontSize: 8 },
    styles: tableTheme,
    columnStyles: colStyles
  });

  // Year 2
  if (state.duration >= 2) {
      doc.addPage();
      drawHeader(); 
      doc.setFontSize(12);
      doc.setFont("Roboto", "bold");
      doc.text(`${t('year2', lang)} ${t('yearDetailed', lang)}`, 14, 50);

      autoTable(doc, {
        startY: 55,
        head: [[t('description', lang), t('unit', lang), t('unitPrice', lang), t('qty', lang), t('monthly', lang), t('annual', lang)]],
        body: y2Data.rows,
        theme: 'grid',
        headStyles: { fillColor: [50, 50, 50], textColor: 255, font: "Roboto", fontSize: 8 },
        styles: tableTheme,
        columnStyles: colStyles
      });
  }

  // Year 3
  if (state.duration >= 3) {
      doc.addPage();
      drawHeader();
      doc.setFontSize(12);
      doc.setFont("Roboto", "bold");
      doc.text(`${t('year3', lang)} ${t('yearDetailed', lang)}`, 14, 50);

      autoTable(doc, {
        startY: 55,
        head: [[t('description', lang), t('unit', lang), t('unitPrice', lang), t('qty', lang), t('monthly', lang), t('annual', lang)]],
        body: y3Data.rows,
        theme: 'grid',
        headStyles: { fillColor: [50, 50, 50], textColor: 255, font: "Roboto", fontSize: 8 },
        styles: tableTheme,
        columnStyles: colStyles
      });
  }

  // --- Grand Summary ---
  
  let finalY = (doc as any).lastAutoTable.finalY + 15;
  if (finalY > 200) {
      doc.addPage();
      drawHeader();
      finalY = 50;
  }

  doc.setFontSize(12);
  doc.setFont("Roboto", "bold");
  doc.text(`${t('grandSummary', lang)} (${state.duration} ${lang === 'vi' ? 'NĂM' : 'YEARS'})`, 14, finalY);

  const summaryBody: any[] = [
      [`${t('year1', lang)} Total`, fmt(y1Data.grandTotal)],
  ];
  if (state.duration >= 2) summaryBody.push([`${t('year2', lang)} Total`, fmt(y2Data.grandTotal)]);
  if (state.duration >= 3) summaryBody.push([`${t('year3', lang)} Total`, fmt(y3Data.grandTotal)]);

  let totalAll = y1Data.grandTotal;
  if (state.duration >= 2) totalAll += y2Data.grandTotal;
  if (state.duration >= 3) totalAll += y3Data.grandTotal;

  summaryBody.push(
      [{ content: t('grandTotal', lang), styles: { fontStyle: 'bold' } }, { content: fmt(totalAll), styles: { fontStyle: 'bold' } }]
  );

  autoTable(doc, {
    startY: finalY + 5,
    head: [[t('period', lang), `${t('totalAmount', lang)} (${currency})`]],
    body: summaryBody,
    theme: 'grid',
    tableWidth: 120,
    headStyles: { fillColor: [80, 80, 80], font: "Roboto" },
    columnStyles: { 1: { halign: 'left' } },
    styles: { font: "Roboto" }
  });

  finalY = (doc as any).lastAutoTable.finalY + 15;

  // Notes
  doc.setFontSize(10);
  doc.setFont("Roboto", "bold");
  doc.text(t('notes', lang), 14, finalY);
  
  doc.setFont("Roboto", "normal");
  doc.setFontSize(9);
  const noteLines = doc.splitTextToSize(quoteData.note, 180);
  doc.text(noteLines, 14, finalY + 6);

  // Signatures
  let sigY = finalY + 40;
  if (sigY > 260) {
      doc.addPage();
      sigY = 50;
  }

  doc.text(t('acceptance', lang), 14, sigY);
  doc.text(t('forCustomer', lang), 14, sigY + 8);
  doc.line(14, sigY + 30, 80, sigY + 30);
  doc.text(t('nameTitle', lang), 14, sigY + 35);

  doc.text(t('forFPT', lang), 114, sigY + 8);
  doc.line(114, sigY + 30, 180, sigY + 30);
  doc.text(t('nameTitle', lang), 114, sigY + 35);

  doc.save(`Quotation_${quoteData.customerName.replace(/\s+/g, '_')}.pdf`);
};

export const generateQuotationDOCX = (
  quoteData: QuotationData,
  state: AppState,
  pricingItems: PricingItem[],
  implementationFeeVND: number,
  currency: 'USD' | 'VND'
) => {
    const rate = state.exchangeRate;
    const lang = quoteData.language;
    const discountMultiplier = 1 - (state.discountRate / 100);
    
    // Explicit format
    const fmt = (valUSD: number) => {
      if (currency === 'USD') {
        return '$' + valUSD.toLocaleString('en-US', { maximumFractionDigits: 0 });
      }
      return (valUSD * rate).toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + ' VND';
    };

    // Helper to generate a table for a specific year
    const createYearTable = (year: 'year1' | 'year2' | 'year3', title: string) => {
        let subtotal = 0;
        const rows: TableRow[] = [];

        // Header Row
        rows.push(new TableRow({
            children: [
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t('description', lang), bold: true })] })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t('unit', lang), bold: true })] })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t('unitPrice', lang), bold: true })] })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t('qty', lang), bold: true })] })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t('monthly', lang), bold: true })] })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t('annual', lang), bold: true })] })] }),
            ]
        }));

        pricingItems.forEach(item => {
            let q = state.quantities[year][item.id] || 0;
            if (item.associatedBaseFeeId && (state.quantities[year][item.associatedBaseFeeId] || 0) === 0) {
                q = 0;
            }
            if (q === 0) return;

            // Apply discount to row
            const monthlyCost = q * item.unitPriceUSD * discountMultiplier;
            const annualCost = monthlyCost * 12;
            subtotal += annualCost;

            rows.push(new TableRow({
                children: [
                    new TableCell({ children: [new Paragraph(item.name)] }),
                    new TableCell({ children: [new Paragraph(item.unit)] }),
                    new TableCell({ children: [new Paragraph(fmt(item.unitPriceUSD))] }),
                    new TableCell({ children: [new Paragraph(q.toString())] }),
                    new TableCell({ children: [new Paragraph(fmt(monthlyCost))] }),
                    new TableCell({ children: [new Paragraph(fmt(annualCost))] }),
                ]
            }));
        });

        // Discount Calculation REMOVED (Baked into rows)
        const netSubtotal = subtotal;

        let premiumSuccessAmt = 0;
        let implementationAmt = 0;

        // Premium Success
        if (state.premiumSuccessRate > 0) {
            premiumSuccessAmt = netSubtotal * state.premiumSuccessRate;
            rows.push(new TableRow({
                children: [
                    new TableCell({ children: [new Paragraph(t('premiumSuccess', lang))], columnSpan: 5 }),
                    new TableCell({ children: [new Paragraph(fmt(premiumSuccessAmt))] }),
                ]
            }));
        }

        // Implementation
        if (year === 'year1' && state.includeImplementation) {
            implementationAmt = implementationFeeVND / state.exchangeRate;
            rows.push(new TableRow({
                children: [
                    new TableCell({ children: [new Paragraph(`${t('implementation', lang)} ${t('onetime', lang)}`)], columnSpan: 5 }),
                    new TableCell({ children: [new Paragraph(fmt(implementationAmt))] }),
                ]
            }));
        }

        const grandTotal = netSubtotal + premiumSuccessAmt + implementationAmt;

        // Total Row
        rows.push(new TableRow({
            children: [
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: `${t('totalVATExcluded', lang)} - ${title}`, bold: true })] })], columnSpan: 5 }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: fmt(grandTotal), bold: true })] })] }),
            ]
        }));

        return { rows, grandTotal };
    };

    const sections = [];
    
    // Header
    sections.push(
        new Paragraph({ text: t('company', lang), heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER }),
        new Paragraph({ text: t('quotation', lang), heading: HeadingLevel.HEADING_2, alignment: AlignmentType.CENTER }),
        new Paragraph({ text: "" }),
        new Paragraph({ children: [new TextRun({ text: `${t('customer', lang)} ${quoteData.customerName}`, bold: true })] }),
        new Paragraph({ text: `Address: ${quoteData.customerAddress}` }),
        new Paragraph({ text: `${t('date', lang)} ${new Date().toLocaleDateString()}` }),
        // Removed Exchange Rate Line
        new Paragraph({ text: "" })
    );

    const y1 = createYearTable('year1', t('year1', lang));
    sections.push(
        new Paragraph({ text: `${t('year1', lang)} ${t('yearDetailed', lang)}`, heading: HeadingLevel.HEADING_3 }),
        new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: y1.rows })
    );

    let grandTotalAll = y1.grandTotal;

    if (state.duration >= 2) {
         const y2 = createYearTable('year2', t('year2', lang));
         grandTotalAll += y2.grandTotal;
         sections.push(
            new Paragraph({ text: "", children: [new PageBreak()] }),
            new Paragraph({ text: `${t('year2', lang)} ${t('yearDetailed', lang)}`, heading: HeadingLevel.HEADING_3 }),
            new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: y2.rows })
         );
    }

    if (state.duration >= 3) {
         const y3 = createYearTable('year3', t('year3', lang));
         grandTotalAll += y3.grandTotal;
         sections.push(
            new Paragraph({ text: "", children: [new PageBreak()] }),
            new Paragraph({ text: `${t('year3', lang)} ${t('yearDetailed', lang)}`, heading: HeadingLevel.HEADING_3 }),
            new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: y3.rows })
         );
    }

    // Summary Rows
    const summaryRows = [
         new TableRow({ children: [ new TableCell({ children: [new Paragraph(`${t('year1', lang)} Total`)] }), new TableCell({ children: [new Paragraph(fmt(y1.grandTotal))] }) ] }),
    ];
    
    // Hack to get totals for summary without re-rendering tables (logic check only)
    const getT = (y: 'year1' | 'year2' | 'year3') => {
        let sub = 0;
        pricingItems.forEach(item => {
             let q = state.quantities[y][item.id] || 0;
             if (item.associatedBaseFeeId && (state.quantities[y][item.associatedBaseFeeId] || 0) === 0) q = 0;
             sub += q * item.unitPriceUSD * 12 * discountMultiplier; // Apply Discount
        });
        const net = sub; // Already discounted
        const ps = net * state.premiumSuccessRate;
        let imp = 0;
        if (y === 'year1' && state.includeImplementation) imp = implementationFeeVND / state.exchangeRate;
        return net + ps + imp;
    };

    if (state.duration >= 2) summaryRows.push(new TableRow({ children: [ new TableCell({ children: [new Paragraph(`${t('year2', lang)} Total`)] }), new TableCell({ children: [new Paragraph(fmt(getT('year2')))] }) ] }));
    if (state.duration >= 3) summaryRows.push(new TableRow({ children: [ new TableCell({ children: [new Paragraph(`${t('year3', lang)} Total`)] }), new TableCell({ children: [new Paragraph(fmt(getT('year3')))] }) ] }));

    summaryRows.push(new TableRow({ children: [ new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: `${t('grandTotal', lang)} (${state.duration} ${lang === 'vi' ? 'NĂM' : 'YEARS'})`, bold: true })] })] }), new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: fmt(grandTotalAll), bold: true })] })] }) ] }));

    sections.push(
        new Paragraph({ text: "" }),
        new Paragraph({ text: t('grandSummary', lang), heading: HeadingLevel.HEADING_3 }),
        new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: summaryRows
        }),
        new Paragraph({ text: "" }),
        new Paragraph({ children: [new TextRun({ text: t('notes', lang), bold: true })] }),
        new Paragraph({ text: quoteData.note })
    );

    const doc = new Document({
        styles: {
          default: {
            // Set default font to Times New Roman for better Vietnamese support in Word
            document: {
              run: {
                font: "Times New Roman",
              },
            },
            heading1: {
              run: {
                font: "Times New Roman",
                size: 32,
                bold: true,
                color: "F37021",
              },
            },
            heading2: {
              run: {
                font: "Times New Roman",
                size: 28,
                bold: true,
              },
            },
            heading3: {
              run: {
                font: "Times New Roman",
                size: 24,
                bold: true,
              },
            },
          },
        },
        sections: [{
            properties: {},
            children: sections,
        }],
    });

    Packer.toBlob(doc).then((blob) => {
        saveFile(blob, `Quotation_${quoteData.customerName.replace(/\s+/g, '_')}.docx`);
    });
};
