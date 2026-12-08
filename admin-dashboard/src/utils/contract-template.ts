import {
  escapeHtml,
  formatContractCurrency,
  numberToVietnameseWords,
  resolveContractContext,
  type ContractPropertyInput,
  type ContractSystemSettings,
} from './contract-context';

export {
  calculateLeaseMonths,
  escapeHtml,
  formatContractCurrency,
  formatContractDate,
  numberToVietnameseWords,
  resolveContractContext,
  type ContractPropertyInput,
  type ContractSystemSettings,
  type ResolvedContractContext,
} from './contract-context';

export function buildRentalContractHtml(
  property: ContractPropertyInput,
  settings: ContractSystemSettings = {},
): string {
  const ctx = resolveContractContext(property, settings);

  const notesHtml = ctx.rentalNotes
    ? `<li>Ghi chú bàn giao và thỏa thuận riêng: <strong>${escapeHtml(ctx.rentalNotes)}</strong></li>`
    : '';

  const landlordInfoLine = ctx.landlordRepresentative
    ? `<p>Đại diện Bên A: <strong>${escapeHtml(ctx.landlordRepresentative)}</strong>${
        ctx.landlordCitizenId
          ? ` , CCCD số: <strong>${escapeHtml(ctx.landlordCitizenId)}</strong>`
          : ''
      }</p>`
    : '';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(ctx.contractTitle)} - ${escapeHtml(ctx.code)}</title>
  <style>
    @page {
      size: A4;
      margin: 20mm 15mm 20mm 30mm;
    }
    body {
      font-family: "Times New Roman", Times, serif;
      font-size: 13pt;
      line-height: 1.45;
      color: #1c1917;
      margin: 0;
      padding: 20px 26px;
      background: #ffffff;
    }
    .header {
      text-align: center;
      margin-bottom: 14px;
    }
    .nation {
      font-size: 13pt;
      font-weight: 700;
      text-transform: uppercase;
      margin: 0;
      letter-spacing: 0.3px;
    }
    .motto {
      font-size: 13pt;
      font-weight: 700;
      text-decoration: underline;
      margin: 3px 0 12px;
    }
    .title {
      font-size: 16pt;
      font-weight: 700;
      text-transform: uppercase;
      margin: 0 0 3px;
    }
    .contract-no {
      font-size: 12pt;
      font-style: italic;
      color: #44403c;
      margin: 0 0 10px;
    }
    .legal-basis {
      font-size: 12pt;
      font-style: italic;
      margin: 0 0 10px;
      padding-left: 12px;
      border-left: 2px solid #d6d3d1;
    }
    .legal-basis p {
      margin: 2px 0;
    }
    .intro-line {
      margin: 8px 0 10px;
    }
    .section-title {
      font-size: 13pt;
      font-weight: 700;
      text-transform: uppercase;
      margin: 12px 0 5px;
      color: #0c0a09;
    }
    .article-title {
      font-size: 13pt;
      font-weight: 700;
      margin: 12px 0 4px;
      color: #0c0a09;
    }
    .party-box {
      border: 1px solid #d6d3d1;
      border-radius: 4px;
      padding: 8px 12px;
      margin-bottom: 8px;
      background: #fafaf9;
    }
    .party-box p {
      margin: 3px 0;
    }
    ul {
      margin: 4px 0 6px;
      padding-left: 20px;
    }
    li {
      margin-bottom: 3px;
    }
    table.spec-table {
      width: 100%;
      border-collapse: collapse;
      margin: 6px 0 8px;
      font-size: 12.5pt;
    }
    table.spec-table td,
    table.spec-table th {
      border: 1px solid #a8a29e;
      padding: 5px 8px;
      text-align: left;
    }
    table.spec-table th {
      background: #f5f5f4;
      font-weight: 700;
    }
    .signatures {
      width: 100%;
      border-collapse: collapse;
      margin-top: 22px;
      page-break-inside: avoid;
    }
    .signatures td {
      width: 50%;
      text-align: center;
      vertical-align: top;
      padding: 6px 12px 72px;
    }
    .sig-role {
      font-weight: 700;
      text-transform: uppercase;
      margin-bottom: 3px;
    }
    .sig-note {
      font-size: 11.5pt;
      font-style: italic;
      color: #57534e;
    }
    @media print {
      body {
        padding: 0;
      }
      .party-box {
        background: transparent;
      }
    }
  </style>
</head>
<body>
  <div class="header">
    <p class="nation">Cộng Hòa Xã Hội Chủ Nghĩa Việt Nam</p>
    <p class="motto">Độc lập - Tự do - Hạnh phúc</p>
    <h1 class="title">${escapeHtml(ctx.contractTitle)}</h1>
    <p class="contract-no">Số: ${escapeHtml(ctx.contractNo)}</p>
  </div>

  <div class="legal-basis">
    <p>Căn cứ Bộ luật Dân sự số 91/2015/QH13 được Quốc hội thông qua ngày 24/11/2015;</p>
    <p>Căn cứ Luật Nhà ở số 27/2023/QH15 và các văn bản quy phạm pháp luật hướng dẫn thi hành;</p>
    <p>Căn cứ vào nhu cầu thực tế và sự thỏa thuận tự nguyện, bình đẳng giữa các bên dưới đây.</p>
  </div>

  <p class="intro-line">
    Hôm nay, ngày <strong>${ctx.signDay}</strong> tháng <strong>${ctx.signMonth}</strong> năm <strong>${ctx.contractYear}</strong>, tại địa chỉ <strong>${escapeHtml(ctx.fullAddress)}</strong>, chúng tôi gồm có:
  </p>

  <div class="party-box">
    <p class="section-title" style="margin-top:0;">Bên Cho Thuê (Gọi tắt là Bên A): Hệ Thống ${escapeHtml(ctx.brand)}</p>
    ${landlordInfoLine}
    <p>Đơn vị quản lý trực tiếp: <strong>${escapeHtml(ctx.houseName)}</strong>, Hotline: <strong>${escapeHtml(ctx.hotline)}</strong></p>
    <p>Địa chỉ liên hệ / cơ sở cho thuê: <strong>${escapeHtml(ctx.landlordAddress)}</strong></p>
    <p>Tài khoản nhận thanh toán: <strong>${escapeHtml(ctx.accountName)}</strong>, Số tài khoản: <strong>${escapeHtml(ctx.accountNumber)}</strong> (${escapeHtml(ctx.bankName)})</p>
  </div>

  <div class="party-box">
    <p class="section-title" style="margin-top:0;">Bên Thuê (Gọi tắt là Bên B):</p>
    <p>Họ và tên khách thuê đại diện: <strong>${escapeHtml(ctx.tenantName)}</strong>, Số điện thoại: <strong>${escapeHtml(ctx.tenantPhone)}</strong></p>
    <p>Số CCCD / CMND: <strong>${escapeHtml(ctx.tenantCccd)}</strong>, Ngày cấp: <strong>${escapeHtml(ctx.tenantCccdDate)}</strong>, Nơi cấp: <strong>${escapeHtml(ctx.tenantCccdPlace)}</strong></p>
    <p>Địa chỉ thường trú: <strong>${escapeHtml(ctx.tenantPermanentAddress)}</strong></p>
    <p>Số người cư trú / sử dụng đăng ký: <strong>${ctx.tenantCount}</strong> người, Số phương tiện (xe máy): <strong>${ctx.vehicleCount}</strong> chiếc</p>
  </div>

  <p class="article-title">Điều 1. Đối tượng cho thuê và Hiện trạng bàn giao</p>
  <ul>
    <li>Bên A đồng ý cho Bên B thuê <strong>${escapeHtml(ctx.unitNoun)} mã ${escapeHtml(ctx.code)} (${escapeHtml(ctx.name)})</strong> thuộc tòa nhà <strong>${escapeHtml(ctx.houseName)}</strong>, tọa lạc tại địa chỉ: <strong>${escapeHtml(ctx.fullAddress)}</strong>.</li>
    <li>Diện tích sử dụng: <strong>${escapeHtml(ctx.areaLabel)}</strong>. Mục đích thuê: sử dụng ${escapeHtml(ctx.usagePurpose)}.</li>
    <li>Hiện trạng khi nhận bàn giao: phòng/mặt bằng sạch sẽ, hệ thống điện nước, khóa cửa, khóa vân tay và trang thiết bị gắn tường hoạt động bình thường.</li>
  </ul>
  <table class="spec-table">
    <tr>
      <th>Hạng mục bàn giao</th>
      <th>Chỉ số / Tình trạng lúc ký nhận</th>
      <th>Đơn giá áp dụng</th>
    </tr>
    <tr>
      <td>Công tơ điện riêng</td>
      <td><strong>${escapeHtml(ctx.initialElecText)}</strong></td>
      <td><strong>${escapeHtml(formatContractCurrency(ctx.elecRate))} / kWh</strong></td>
    </tr>
    <tr>
      <td>Đồng hồ nước máy</td>
      <td><strong>${escapeHtml(ctx.initialWaterText)}</strong></td>
      <td><strong>${escapeHtml(formatContractCurrency(ctx.waterRate))} / m³</strong></td>
    </tr>
    <tr>
      <td>Phí dịch vụ quản lý</td>
      <td>Vệ sinh chung, rác, an ninh tòa nhà</td>
      <td><strong>${ctx.serviceFeeValue > 0 ? `${escapeHtml(formatContractCurrency(ctx.serviceFeeValue))} / tháng` : 'Miễn phí'}</strong></td>
    </tr>
  </table>

  <p class="article-title">Điều 2. Thời hạn thuê</p>
  <ul>
    <li>Thời hạn thuê: <strong>${escapeHtml(ctx.leasePeriodLabel)}</strong>.</li>
    <li>Gia hạn hợp đồng: Trước khi hợp đồng hết hạn ít nhất <strong>30 ngày</strong>, hai bên cùng trao đổi về việc gia hạn. Nếu hai bên thống nhất tiếp tục thuê sẽ ký phụ lục gia hạn hoặc hợp đồng mới; trường hợp không gia hạn, hai bên tiến hành thủ tục thanh lý và bàn giao theo Điều 6.</li>
  </ul>

  <p class="article-title">Điều 3. Giá thuê, Tiền đặt cọc và Phương thức thanh toán</p>
  <ul>
    <li>Giá thuê cố định hàng tháng: <strong>${escapeHtml(formatContractCurrency(ctx.rentValue))} / tháng</strong> (Bằng chữ: <em>${escapeHtml(numberToVietnameseWords(ctx.rentValue))}</em>). Giá thuê này không thay đổi trong suốt thời hạn hợp đồng đang có hiệu lực.</li>
    <li>Tiền đặt cọc bảo đảm thực hiện hợp đồng: <strong>${escapeHtml(formatContractCurrency(ctx.depositValue))}</strong> (Bằng chữ: <em>${escapeHtml(numberToVietnameseWords(ctx.depositValue))}</em>). Tiền cọc không được tự ý cấn trừ vào tiền thuê tháng cuối nếu chưa có sự đồng ý của Bên A.</li>
    <li>Thời hạn thanh toán: Bên B thanh toán tiền thuê phòng và các khoản phí điện, nước, dịch vụ phát sinh từ <strong>ngày 01 đến ngày 05 hàng tháng</strong> qua chuyển khoản ngân hàng/ví điện tử theo thông tin tài khoản Bên A đã nêu hoặc tiền mặt có biên nhận.</li>
  </ul>

  <p class="article-title">Điều 4. Quyền và Nghĩa vụ của Bên A (Bên cho thuê)</p>
  <ul>
    <li>Bàn giao đúng diện tích, đúng thời gian và đảm bảo quyền sử dụng ổn định, độc lập, an toàn cho Bên B trong suốt thời gian thuê.</li>
    <li>Giữ ổn định mức giá thuê đã thỏa thuận tại Điều 3; thông báo công khai và minh bạch chỉ số điện, nước định kỳ hàng tháng.</li>
    <li>Hỗ trợ hướng dẫn và thực hiện thủ tục khai báo tạm trú/lưu trú với công an địa phương sau khi Bên B cung cấp đủ giấy tờ tùy thân hợp lệ.</li>
    <li>Bảo trì kết cấu xây dựng chính, đường dây điện âm tường, đường ống cấp thoát nước và hệ thống PCCC chung của tòa nhà; tôn trọng không gian riêng tư của Bên B và thông báo trước khi cần kiểm tra, sửa chữa (trừ trường hợp khẩn cấp).</li>
    <li>Hoàn trả đầy đủ 100% tiền đặt cọc cho Bên B khi hợp đồng chấm dứt đúng quy định và hoàn tất bàn giao.</li>
  </ul>

  <p class="article-title">Điều 5. Quyền và Nghĩa vụ của Bên B (Bên thuê)</p>
  <ul>
    <li>Thanh toán đầy đủ và đúng hạn tiền thuê cùng các chi phí điện, nước, dịch vụ từ ngày 01 đến ngày 05 hàng tháng.</li>
    <li>Cung cấp đầy đủ bản sao/thông tin CCCD và thông tin người cùng ở cho Bên A để đăng ký tạm trú theo quy định của pháp luật; không cho người ngoài cư trú qua đêm dài ngày hoặc sang nhượng, cho thuê lại khi chưa có sự đồng ý bằng văn bản của Bên A.</li>
    <li>Chấp hành nghiêm túc nội quy tòa nhà, giữ gìn vệ sinh chung, giữ trật tự sau 22:00 giờ hàng ngày; tuyệt đối không tàng trữ, sử dụng chất cấm, chất dễ cháy nổ, vũ khí hoặc tổ chức hành vi vi phạm pháp luật.</li>
    <li>Không tự ý đục phá tường, thay đổi kết cấu hoặc lắp đặt thêm thiết bị công suất lớn gây quá tải hệ thống điện; có trách nhiệm bảo quản tài sản bàn giao và bồi thường thiệt hại nếu làm hư hỏng do lỗi chủ quan của Bên B (trừ hao mòn tự nhiên).</li>
  </ul>

  <p class="article-title">Điều 6. Chấm dứt hợp đồng, Hoàn trả tiền cọc và Xử lý vi phạm</p>
  <ul>
    <li>Thông báo chấm dứt trước hạn: Bên nào muốn chấm dứt hợp đồng trước thời hạn phải thông báo trước cho bên còn lại tối thiểu <strong>30 ngày</strong> bằng văn bản hoặc tin nhắn xác nhận.</li>
    <li>Trường hợp Bên B tự ý dọn đi hoặc đơn phương hủy hợp đồng trước hạn mà không báo trước đủ 30 ngày (trừ lý do bất khả kháng được hai bên thống nhất), Bên B sẽ mất toàn bộ số tiền đặt cọc đã nộp.</li>
    <li>Trường hợp Bên A đơn phương chấm dứt hợp đồng trước hạn trái thỏa thuận, Bên A phải hoàn trả toàn bộ tiền đặt cọc và bồi thường cho Bên B một khoản tương đương số tiền đã đặt cọc.</li>
    <li>Quy trình hoàn cọc khi hết hạn hợp đồng: Khi kết thúc đúng hạn (hoặc báo trước đủ 30 ngày), hai bên kiểm tra hiện trạng tài sản bàn giao và chốt chỉ số điện nước cuối kỳ; Bên A hoàn trả <strong>100% tiền đặt cọc</strong> cho Bên B (sau khi trừ công nợ/chi phí khắc phục hư hỏng nếu có) trong vòng <strong>03 ngày làm việc</strong> kể từ ngày bàn giao phòng/mặt bằng.</li>
    <li>Xử lý chậm thanh toán: Nếu Bên B chậm thanh toán tiền thuê và chi phí định kỳ quá <strong>07 ngày</strong> kể từ hạn cuối ngày 05 hàng tháng mà không có lý do chính đáng được Bên A chấp thuận, Bên A có quyền đơn phương chấm dứt hợp đồng, thu hồi lại tài sản cho thuê và cấn trừ công nợ còn thiếu vào tiền đặt cọc.</li>
  </ul>

  <p class="article-title">Điều 7. Điều khoản chung và Hiệu lực hợp đồng</p>
  <ul>
    <li>Hai bên cam kết đọc kỹ, hiểu rõ và thực hiện nghiêm túc toàn bộ quyền và nghĩa vụ trong hợp đồng. Mọi sửa đổi, bổ sung phải được lập thành phụ lục văn bản có xác nhận của hai bên.</li>
    <li>Trường hợp phát sinh tranh chấp, hai bên ưu tiên thương lượng, hòa giải trên tinh thần hợp tác; nếu không đạt được thỏa thuận, vụ việc sẽ được chuyển đến Tòa án nhân dân có thẩm quyền tại TP. Hồ Chí Minh giải quyết theo quy định của pháp luật Việt Nam.</li>
    <li>Hợp đồng này được lập thành <strong>02 (hai) bản</strong> có giá trị pháp lý như nhau, mỗi bên giữ <strong>01 (một) bản</strong> và có hiệu lực kể từ ngày ký.</li>
    ${notesHtml}
  </ul>

  <table class="signatures">
    <tr>
      <td>
        <div class="sig-role">Đại diện Bên A (Bên cho thuê)</div>
        <div class="sig-note">(Ký và ghi rõ họ tên)</div>
      </td>
      <td>
        <div class="sig-role">Bên B (Bên thuê)</div>
        <div class="sig-note">(Ký và ghi rõ họ tên)</div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}


/**
 * Tạo Buffer file .docx OpenXML thật (nạp động thư viện docx để giảm kích thước bundle ban đầu).
 */
export async function buildRentalContractDocxBuffer(
  property: ContractPropertyInput,
  settings: ContractSystemSettings = {},
): Promise<Uint8Array> {
  const { buildRentalContractDocxBuffer: buildBuffer } = await import('./contract-docx');
  return buildBuffer(property, settings);
}

export function printRentalContract(
  property: ContractPropertyInput,
  settings: ContractSystemSettings = {},
): void {
  const html = buildRentalContractHtml(property, settings);
  const printWindow = window.open('', '_blank', 'width=900,height=720');
  if (printWindow) {
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 250);
    return;
  }

  // Fallback nếu trình duyệt chặn popup: in thông qua iframe ẩn
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        iframe.remove();
      }, 1500);
    }, 250);
  }
}


export async function downloadRentalContractDoc(
  property: ContractPropertyInput,
  settings: ContractSystemSettings = {},
): Promise<void> {
  const { buildRentalContractDocxBlob } = await import('./contract-docx');
  const blob = await buildRentalContractDocxBlob(property, settings);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeCode = (property.code || 'Phong').replace(/[^a-zA-Z0-9_-]/g, '_');
  link.href = url;
  link.download = `Hop_Dong_Thue_${safeCode}.docx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
