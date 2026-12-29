import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { sanitizeDemoDisplayText, sanitizeDemoCodeText } from './authSessionHelpers';

const getStudentsListStr = (item) => {
  if (Array.isArray(item.members) && item.members.length > 0) {
    return item.members.map(m => sanitizeDemoDisplayText(m.name)).join(', ');
  }
  return sanitizeDemoDisplayText(item.student_name) || '';
};

const getUsnsListStr = (item) => {
  if (Array.isArray(item.members) && item.members.length > 0) {
    return item.members.map(m => sanitizeDemoCodeText(m.usn || m.usn_or_emp_id)).filter(Boolean).join(', ');
  }
  return sanitizeDemoCodeText(item.student_usn) || '';
};

const getTypeStr = (item) => {
  if (item.type === 'Team') {
    return item.team_name ? `Team (${sanitizeDemoDisplayText(item.team_name)})` : 'Team';
  }
  return 'Individual';
};

export const exportToExcel = (data, filename = 'SMVITM_Student_Achievement_Report', department = 'All Departments') => {
  const deptLabel = (!department || department === 'All' || department === 'All Departments') ? 'All Departments' : department;
  const flattened = data.map(item => ({
    'Report Header': `SMVITM - Student Achievement Report (${deptLabel})`,
    'Achievement ID': item.achievement_id,
    'Type': getTypeStr(item),
    'Student(s)': getStudentsListStr(item),
    'USN(s)': getUsnsListStr(item),
    'Department': item.student_dept,
    'Category': item.category,
    'Achievement Title': sanitizeDemoDisplayText(item.title),
    'Level': item.level,
    'Position / Award': item.position,
    'Event Date': item.achievement_date,
    'Status': item.status,
    'Submission Date': item.submitted_at ? new Date(item.submitted_at).toLocaleDateString() : '',
  }));

  const worksheet = XLSX.utils.json_to_sheet(flattened);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Achievements');
  XLSX.writeFile(workbook, `${filename}_${Date.now()}.xlsx`);
};

export const exportToPdf = (records, filename = 'SMVITM_Student_Achievement_Report', title = 'SMVITM - Student Achievement Report', department = 'All Departments') => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const deptLabel = (!department || department === 'All' || department === 'All Departments') ? 'All Departments' : department;
  const headerReportTitle = title || `SMVITM - Student Achievement Report (${deptLabel})`;

  // Institutional Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(139, 26, 58); // Maroon
  doc.text('SMVITM - Shri Madhwa Vadiraja Institute of Technology and Management, Bantakal, Udupi', 148, 14, { align: 'center' });

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(headerReportTitle, 148, 21, { align: 'center' });

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Department: ${deptLabel}`, 148, 27, { align: 'center' });

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text(`Generated on: ${new Date().toLocaleString()} | Total Records: ${records.length}`, 148, 32, { align: 'center' });

  const headers = [['ID', 'Type', 'Student(s)', 'USN(s)', 'Department', 'Category', 'Achievement Title', 'Level', 'Position', 'Date', 'Status']];
  const rows = records.map(r => [
    r.achievement_id,
    getTypeStr(r),
    getStudentsListStr(r),
    getUsnsListStr(r),
    r.student_dept,
    r.category,
    sanitizeDemoDisplayText(r.title),
    r.level,
    r.position,
    r.achievement_date,
    r.status,
  ]);

  autoTable(doc, {
    head: headers,
    body: rows,
    startY: 36,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2,
    },
    headStyles: {
      fillColor: [139, 26, 58],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  doc.save(`${filename}_${Date.now()}.pdf`);
};
