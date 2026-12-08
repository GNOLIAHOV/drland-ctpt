import {
  AlignmentType,
  BorderStyle,
  convertMillimetersToTwip,
  Document,
  Footer,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType,
} from 'docx';

import {
  formatContractCurrency,
  numberToVietnameseWords,
  resolveContractContext,
  type ContractPropertyInput,
  type ContractSystemSettings,
  type ResolvedContractContext,
} from './contract-context';

// Khổ giấy A4 chuẩn thể thức văn bản Việt Nam (Nghị định 30/2020/NĐ-CP)
// Rộng 210mm x Cao 297mm | Lề Trái 30mm, Phải 15mm, Trên 20mm, Dưới 20mm
const A4_WIDTH_TWIP = convertMillimetersToTwip(210);
const A4_HEIGHT_TWIP = convertMillimetersToTwip(297);
const MARGIN_TOP_TWIP = convertMillimetersToTwip(20);
const MARGIN_BOTTOM_TWIP = convertMillimetersToTwip(20);
const MARGIN_LEFT_TWIP = convertMillimetersToTwip(30);
const MARGIN_RIGHT_TWIP = convertMillimetersToTwip(15);
const CONTENT_WIDTH_TWIP = A4_WIDTH_TWIP - MARGIN_LEFT_TWIP - MARGIN_RIGHT_TWIP; // 165mm

const FONT_NAME = 'Times New Roman';
const BODY_SIZE_HP = 26; // 13pt
const TITLE_SIZE_HP = 32; // 16pt
const SMALL_SIZE_HP = 24; // 12pt
const LINE_SPACING_TWIP = 288; // 1.2x

interface RunOptions {
  size?: number;
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  color?: string;
}

function docRun(text: string, opts: RunOptions = {}): TextRun {
  return new TextRun({
    text,
    font: FONT_NAME,
    size: opts.size ?? BODY_SIZE_HP,
    bold: opts.bold,
    italics: opts.italics,
    color: opts.color ?? '1C1917',
    underline: opts.underline ? { type: UnderlineType.SINGLE } : undefined,
  });
}

interface ParaOptions {
  alignment?: (typeof AlignmentType)[keyof typeof AlignmentType];
  before?: number;
  after?: number;
  leftIndent?: number;
  hanging?: number;
  keepNext?: boolean;
}

function docPara(children: TextRun[] | string, opts: ParaOptions = {}): Paragraph {
  const runs = typeof children === 'string' ? [docRun(children)] : children;
  return new Paragraph({
    children: runs,
    alignment: opts.alignment ?? AlignmentType.JUSTIFIED,
    keepNext: opts.keepNext,
    spacing: {
      before: opts.before ?? 0,
      after: opts.after ?? 70,
      line: LINE_SPACING_TWIP,
    },
    indent:
      opts.leftIndent || opts.hanging
        ? { left: opts.leftIndent, hanging: opts.hanging }
        : undefined,
  });
}

function docArticleHeading(title: string): Paragraph {
  return docPara([docRun(title, { bold: true, color: '0C0A09' })], {
    alignment: AlignmentType.LEFT,
    before: 160,
    after: 60,
    keepNext: true,
  });
}

function docBullet(runs: TextRun[]): Paragraph {
  return docPara([docRun('-  ', { bold: true }), ...runs], {
    alignment: AlignmentType.JUSTIFIED,
    before: 0,
    after: 60,
    leftIndent: 320,
    hanging: 180,
  });
}

function createPartyBoxTable(heading: string, lines: TextRun[][]): Table {
  const boxBorder = { style: BorderStyle.SINGLE, size: 4, color: 'D6D3D1' };
  const paragraphs: Paragraph[] = [
    docPara([docRun(heading, { bold: true, color: '0C0A09' })], {
      alignment: AlignmentType.LEFT,
      before: 0,
      after: 60,
    }),
    ...lines.map((lineRuns, idx) =>
      docPara(lineRuns, {
        alignment: AlignmentType.LEFT,
        before: 0,
        after: idx === lines.length - 1 ? 0 : 40,
      }),
    ),
  ];

  return new Table({
    width: { size: CONTENT_WIDTH_TWIP, type: WidthType.DXA },
    columnWidths: [CONTENT_WIDTH_TWIP],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: CONTENT_WIDTH_TWIP, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FAFAF9' },
            margins: { top: 110, bottom: 110, left: 160, right: 160 },
            borders: {
              top: boxBorder,
              bottom: boxBorder,
              left: boxBorder,
              right: boxBorder,
            },
            children: paragraphs,
          }),
        ],
      }),
    ],
  });
}

function createHandoverSpecTable(ctx: ResolvedContractContext): Table {
  const col1 = Math.round(CONTENT_WIDTH_TWIP * 0.30);
  const col2 = Math.round(CONTENT_WIDTH_TWIP * 0.38);
  const col3 = CONTENT_WIDTH_TWIP - col1 - col2;
  const cellBorder = { style: BorderStyle.SINGLE, size: 6, color: 'A8A29E' };
  const borders = {
    top: cellBorder,
    bottom: cellBorder,
    left: cellBorder,
    right: cellBorder,
  };
  const cellMargins = { top: 75, bottom: 75, left: 110, right: 110 };

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      { text: 'Hạng mục bàn giao', width: col1 },
      { text: 'Chỉ số / Tình trạng lúc ký nhận', width: col2 },
      { text: 'Đơn giá áp dụng', width: col3 },
    ].map(
      (col) =>
        new TableCell({
          width: { size: col.width, type: WidthType.DXA },
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F5F5F4' },
          margins: cellMargins,
          borders,
          children: [
            docPara([docRun(col.text, { bold: true, size: SMALL_SIZE_HP })], {
              alignment: AlignmentType.LEFT,
              after: 0,
            }),
          ],
        }),
    ),
  });

  const bodyRowsData = [
    [
      { text: 'Công tơ điện riêng', bold: false },
      { text: ctx.initialElecText, bold: true },
      { text: `${formatContractCurrency(ctx.elecRate)} / kWh`, bold: true },
    ],
    [
      { text: 'Đồng hồ nước máy', bold: false },
      { text: ctx.initialWaterText, bold: true },
      { text: `${formatContractCurrency(ctx.waterRate)} / m³`, bold: true },
    ],
    [
      { text: 'Phí dịch vụ quản lý', bold: false },
      { text: 'Vệ sinh chung, rác, an ninh tòa nhà', bold: false },
      {
        text:
          ctx.serviceFeeValue > 0
            ? `${formatContractCurrency(ctx.serviceFeeValue)} / tháng`
            : 'Miễn phí',
        bold: true,
      },
    ],
  ];

  const colWidths = [col1, col2, col3];
  const bodyRows = bodyRowsData.map(
    (cells) =>
      new TableRow({
        cantSplit: true,
        children: cells.map(
          (cell, i) =>
            new TableCell({
              width: { size: colWidths[i], type: WidthType.DXA },
              margins: cellMargins,
              borders,
              children: [
                docPara([docRun(cell.text, { bold: cell.bold, size: SMALL_SIZE_HP })], {
                  alignment: AlignmentType.LEFT,
                  after: 0,
                }),
              ],
            }),
        ),
      }),
  );

  return new Table({
    width: { size: CONTENT_WIDTH_TWIP, type: WidthType.DXA },
    columnWidths: colWidths,
    rows: [headerRow, ...bodyRows],
  });
}

function createSignatureTable(): Table {
  const halfWidth = Math.floor(CONTENT_WIDTH_TWIP / 2);
  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const invisibleBorders = {
    top: noBorder,
    bottom: noBorder,
    left: noBorder,
    right: noBorder,
  };

  const makeSigCell = (role: string, width: number) =>
    new TableCell({
      width: { size: width, type: WidthType.DXA },
      borders: invisibleBorders,
      margins: { top: 120, bottom: 80, left: 100, right: 100 },
      children: [
        docPara([docRun(role, { bold: true })], {
          alignment: AlignmentType.CENTER,
          after: 40,
          keepNext: true,
        }),
        docPara([docRun('(Ký và ghi rõ họ tên)', { italics: true, size: SMALL_SIZE_HP, color: '57534E' })], {
          alignment: AlignmentType.CENTER,
          after: 1100,
        }),
      ],
    });

  return new Table({
    width: { size: CONTENT_WIDTH_TWIP, type: WidthType.DXA },
    columnWidths: [halfWidth, CONTENT_WIDTH_TWIP - halfWidth],
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeSigCell('ĐẠI DIỆN BÊN A (BÊN CHO THUÊ)', halfWidth),
          makeSigCell('BÊN B (BÊN THUÊ)', CONTENT_WIDTH_TWIP - halfWidth),
        ],
      }),
    ],
  });
}

/**
 * Tạo đối tượng Document OpenXML (.docx) chuẩn A4 theo thể thức văn bản Việt Nam.
 */
export function buildRentalContractDocx(
  property: ContractPropertyInput,
  settings: ContractSystemSettings = {},
): Document {
  const ctx = resolveContractContext(property, settings);

  const partyALines: TextRun[][] = [];
  if (ctx.landlordRepresentative) {
    const repRuns: TextRun[] = [
      docRun('Đại diện Bên A: '),
      docRun(ctx.landlordRepresentative, { bold: true }),
    ];
    if (ctx.landlordCitizenId) {
      repRuns.push(docRun(', CCCD số: '), docRun(ctx.landlordCitizenId, { bold: true }));
    }
    partyALines.push(repRuns);
  }
  partyALines.push(
    [
      docRun('Đơn vị quản lý trực tiếp: '),
      docRun(ctx.houseName, { bold: true }),
      docRun(', Hotline: '),
      docRun(ctx.hotline, { bold: true }),
    ],
    [
      docRun('Địa chỉ liên hệ / cơ sở cho thuê: '),
      docRun(ctx.landlordAddress, { bold: true }),
    ],
    [
      docRun('Tài khoản nhận thanh toán: '),
      docRun(ctx.accountName, { bold: true }),
      docRun(', Số tài khoản: '),
      docRun(ctx.accountNumber, { bold: true }),
      docRun(` (${ctx.bankName})`),
    ],
  );

  const partyBLines: TextRun[][] = [
    [
      docRun('Họ và tên khách thuê đại diện: '),
      docRun(ctx.tenantName, { bold: true }),
      docRun(', Số điện thoại: '),
      docRun(ctx.tenantPhone, { bold: true }),
    ],
    [
      docRun('Số CCCD / CMND: '),
      docRun(ctx.tenantCccd, { bold: true }),
      docRun(', Ngày cấp: '),
      docRun(ctx.tenantCccdDate, { bold: true }),
      docRun(', Nơi cấp: '),
      docRun(ctx.tenantCccdPlace, { bold: true }),
    ],
    [
      docRun('Địa chỉ thường trú: '),
      docRun(ctx.tenantPermanentAddress, { bold: true }),
    ],
    [
      docRun('Số người cư trú / sử dụng đăng ký: '),
      docRun(String(ctx.tenantCount), { bold: true }),
      docRun(' người, Số phương tiện (xe máy): '),
      docRun(String(ctx.vehicleCount), { bold: true }),
      docRun(' chiếc'),
    ],
  ];

  const spacerPara = () =>
    docPara([], { before: 0, after: 80, alignment: AlignmentType.LEFT });

  const article7Bullets: Paragraph[] = [
    docBullet([
      docRun(
        'Hai bên cam kết đọc kỹ, hiểu rõ và thực hiện nghiêm túc toàn bộ quyền và nghĩa vụ trong hợp đồng. Mọi sửa đổi, bổ sung phải được lập thành phụ lục văn bản có xác nhận của hai bên.',
      ),
    ]),
    docBullet([
      docRun(
        'Trường hợp phát sinh tranh chấp, hai bên ưu tiên thương lượng, hòa giải trên tinh thần hợp tác; nếu không đạt được thỏa thuận, vụ việc sẽ được chuyển đến Tòa án nhân dân có thẩm quyền tại TP. Hồ Chí Minh giải quyết theo quy định của pháp luật Việt Nam.',
      ),
    ]),
    docBullet([
      docRun('Hợp đồng này được lập thành '),
      docRun('02 (hai) bản', { bold: true }),
      docRun(' có giá trị pháp lý như nhau, mỗi bên giữ '),
      docRun('01 (một) bản', { bold: true }),
      docRun(' và có hiệu lực kể từ ngày ký.'),
    ]),
  ];

  if (ctx.rentalNotes) {
    article7Bullets.push(
      docBullet([
        docRun('Ghi chú bàn giao và thỏa thuận riêng: '),
        docRun(ctx.rentalNotes, { bold: true }),
      ]),
    );
  }

  return new Document({
    creator: `Hệ thống ${ctx.brand}`,
    title: `${ctx.contractTitle} - ${ctx.code}`,
    description: `Hợp đồng thuê ${ctx.code} tạo tự động từ hồ sơ phòng DRLAND`,
    sections: [
      {
        properties: {
          page: {
            size: {
              width: A4_WIDTH_TWIP,
              height: A4_HEIGHT_TWIP,
            },
            margin: {
              top: MARGIN_TOP_TWIP,
              bottom: MARGIN_BOTTOM_TWIP,
              left: MARGIN_LEFT_TWIP,
              right: MARGIN_RIGHT_TWIP,
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  docRun(`${ctx.contractNo} | Trang `, { size: 20, color: '78716C' }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: FONT_NAME,
                    size: 20,
                    color: '78716C',
                  }),
                  docRun(' / ', { size: 20, color: '78716C' }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    font: FONT_NAME,
                    size: 20,
                    color: '78716C',
                  }),
                ],
              }),
            ],
          }),
        },
        children: [
          // Quốc hiệu - Tiêu ngữ - Tiêu đề hợp đồng
          docPara([docRun('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { bold: true })], {
            alignment: AlignmentType.CENTER,
            after: 30,
          }),
          docPara([docRun('Độc lập - Tự do - Hạnh phúc', { bold: true, underline: true })], {
            alignment: AlignmentType.CENTER,
            after: 180,
          }),
          docPara([docRun(ctx.contractTitle, { bold: true, size: TITLE_SIZE_HP })], {
            alignment: AlignmentType.CENTER,
            after: 40,
          }),
          docPara([docRun(`Số: ${ctx.contractNo}`, { italics: true, size: SMALL_SIZE_HP, color: '44403C' })], {
            alignment: AlignmentType.CENTER,
            after: 140,
          }),

          // Căn cứ pháp lý
          docPara(
            [docRun('Căn cứ Bộ luật Dân sự số 91/2015/QH13 được Quốc hội thông qua ngày 24/11/2015;', { italics: true, size: SMALL_SIZE_HP })],
            { alignment: AlignmentType.LEFT, after: 30, leftIndent: 200 },
          ),
          docPara(
            [docRun('Căn cứ Luật Nhà ở số 27/2023/QH15 và các văn bản quy phạm pháp luật hướng dẫn thi hành;', { italics: true, size: SMALL_SIZE_HP })],
            { alignment: AlignmentType.LEFT, after: 30, leftIndent: 200 },
          ),
          docPara(
            [docRun('Căn cứ vào nhu cầu thực tế và sự thỏa thuận tự nguyện, bình đẳng giữa các bên dưới đây.', { italics: true, size: SMALL_SIZE_HP })],
            { alignment: AlignmentType.LEFT, after: 120, leftIndent: 200 },
          ),

          docPara(
            [
              docRun('Hôm nay, ngày '),
              docRun(ctx.signDay, { bold: true }),
              docRun(' tháng '),
              docRun(ctx.signMonth, { bold: true }),
              docRun(' năm '),
              docRun(String(ctx.contractYear), { bold: true }),
              docRun(', tại địa chỉ '),
              docRun(ctx.fullAddress, { bold: true }),
              docRun(', chúng tôi gồm có:'),
            ],
            { after: 110 },
          ),

          // Bên A & Bên B
          createPartyBoxTable(`BÊN CHO THUÊ (GỌI TẮT LÀ BÊN A): HỆ THỐNG ${ctx.brand.toUpperCase()}`, partyALines),
          spacerPara(),
          createPartyBoxTable('BÊN THUÊ (GỌI TẮT LÀ BÊN B):', partyBLines),

          // Điều 1
          docArticleHeading('Điều 1. Đối tượng cho thuê và Hiện trạng bàn giao'),
          docBullet([
            docRun('Bên A đồng ý cho Bên B thuê '),
            docRun(`${ctx.unitNoun} mã ${ctx.code} (${ctx.name})`, { bold: true }),
            docRun(' thuộc tòa nhà '),
            docRun(ctx.houseName, { bold: true }),
            docRun(', tọa lạc tại địa chỉ: '),
            docRun(ctx.fullAddress, { bold: true }),
            docRun('.'),
          ]),
          docBullet([
            docRun('Diện tích sử dụng: '),
            docRun(ctx.areaLabel, { bold: true }),
            docRun(`. Mục đích thuê: sử dụng ${ctx.usagePurpose}.`),
          ]),
          docBullet([
            docRun(
              'Hiện trạng khi nhận bàn giao: phòng/mặt bằng sạch sẽ, hệ thống điện nước, khóa cửa, khóa vân tay và trang thiết bị gắn tường hoạt động bình thường.',
            ),
          ]),
          createHandoverSpecTable(ctx),

          // Điều 2
          docArticleHeading('Điều 2. Thời hạn thuê'),
          docBullet([
            docRun('Thời hạn thuê: '),
            docRun(ctx.leasePeriodLabel, { bold: true }),
            docRun('.'),
          ]),
          docBullet([
            docRun('Gia hạn hợp đồng: Trước khi hợp đồng hết hạn ít nhất '),
            docRun('30 ngày', { bold: true }),
            docRun(
              ', hai bên cùng trao đổi về việc gia hạn. Nếu hai bên thống nhất tiếp tục thuê sẽ ký phụ lục gia hạn hoặc hợp đồng mới; trường hợp không gia hạn, hai bên tiến hành thủ tục thanh lý và bàn giao theo Điều 6.',
            ),
          ]),

          // Điều 3
          docArticleHeading('Điều 3. Giá thuê, Tiền đặt cọc và Phương thức thanh toán'),
          docBullet([
            docRun('Giá thuê cố định hàng tháng: '),
            docRun(`${formatContractCurrency(ctx.rentValue)} / tháng`, { bold: true }),
            docRun(' (Bằng chữ: '),
            docRun(numberToVietnameseWords(ctx.rentValue), { italics: true }),
            docRun('). Giá thuê này không thay đổi trong suốt thời hạn hợp đồng đang có hiệu lực.'),
          ]),
          docBullet([
            docRun('Tiền đặt cọc bảo đảm thực hiện hợp đồng: '),
            docRun(formatContractCurrency(ctx.depositValue), { bold: true }),
            docRun(' (Bằng chữ: '),
            docRun(numberToVietnameseWords(ctx.depositValue), { italics: true }),
            docRun(
              '). Tiền cọc không được tự ý cấn trừ vào tiền thuê tháng cuối nếu chưa có sự đồng ý của Bên A.',
            ),
          ]),
          docBullet([
            docRun(
              'Thời hạn thanh toán: Bên B thanh toán tiền thuê phòng và các khoản phí điện, nước, dịch vụ phát sinh từ ',
            ),
            docRun('ngày 01 đến ngày 05 hàng tháng', { bold: true }),
            docRun(
              ' qua chuyển khoản ngân hàng/ví điện tử theo thông tin tài khoản Bên A đã nêu hoặc tiền mặt có biên nhận.',
            ),
          ]),

          // Điều 4
          docArticleHeading('Điều 4. Quyền và Nghĩa vụ của Bên A (Bên cho thuê)'),
          docBullet([
            docRun(
              'Bàn giao đúng diện tích, đúng thời gian và đảm bảo quyền sử dụng ổn định, độc lập, an toàn cho Bên B trong suốt thời gian thuê.',
            ),
          ]),
          docBullet([
            docRun(
              'Giữ ổn định mức giá thuê đã thỏa thuận tại Điều 3; thông báo công khai và minh bạch chỉ số điện, nước định kỳ hàng tháng.',
            ),
          ]),
          docBullet([
            docRun(
              'Hỗ trợ hướng dẫn và thực hiện thủ tục khai báo tạm trú/lưu trú với công an địa phương sau khi Bên B cung cấp đủ giấy tờ tùy thân hợp lệ.',
            ),
          ]),
          docBullet([
            docRun(
              'Bảo trì kết cấu xây dựng chính, đường dây điện âm tường, đường ống cấp thoát nước và hệ thống PCCC chung của tòa nhà; tôn trọng không gian riêng tư của Bên B và thông báo trước khi cần kiểm tra, sửa chữa (trừ trường hợp khẩn cấp).',
            ),
          ]),
          docBullet([
            docRun(
              'Hoàn trả đầy đủ 100% tiền đặt cọc cho Bên B khi hợp đồng chấm dứt đúng quy định và hoàn tất bàn giao.',
            ),
          ]),

          // Điều 5
          docArticleHeading('Điều 5. Quyền và Nghĩa vụ của Bên B (Bên thuê)'),
          docBullet([
            docRun(
              'Thanh toán đầy đủ và đúng hạn tiền thuê cùng các chi phí điện, nước, dịch vụ từ ngày 01 đến ngày 05 hàng tháng.',
            ),
          ]),
          docBullet([
            docRun(
              'Cung cấp đầy đủ bản sao/thông tin CCCD và thông tin người cùng ở cho Bên A để đăng ký tạm trú theo quy định của pháp luật; không cho người ngoài cư trú qua đêm dài ngày hoặc sang nhượng, cho thuê lại khi chưa có sự đồng ý bằng văn bản của Bên A.',
            ),
          ]),
          docBullet([
            docRun(
              'Chấp hành nghiêm túc nội quy tòa nhà, giữ gìn vệ sinh chung, giữ trật tự sau 22:00 giờ hàng ngày; tuyệt đối không tàng trữ, sử dụng chất cấm, chất dễ cháy nổ, vũ khí hoặc tổ chức hành vi vi phạm pháp luật.',
            ),
          ]),
          docBullet([
            docRun(
              'Không tự ý đục phá tường, thay đổi kết cấu hoặc lắp đặt thêm thiết bị công suất lớn gây quá tải hệ thống điện; có trách nhiệm bảo quản tài sản bàn giao và bồi thường thiệt hại nếu làm hư hỏng do lỗi chủ quan của Bên B (trừ hao mòn tự nhiên).',
            ),
          ]),

          // Điều 6
          docArticleHeading('Điều 6. Chấm dứt hợp đồng, Hoàn trả tiền cọc và Xử lý vi phạm'),
          docBullet([
            docRun(
              'Thông báo chấm dứt trước hạn: Bên nào muốn chấm dứt hợp đồng trước thời hạn phải thông báo trước cho bên còn lại tối thiểu ',
            ),
            docRun('30 ngày', { bold: true }),
            docRun(' bằng văn bản hoặc tin nhắn xác nhận.'),
          ]),
          docBullet([
            docRun(
              'Trường hợp Bên B tự ý dọn đi hoặc đơn phương hủy hợp đồng trước hạn mà không báo trước đủ 30 ngày (trừ lý do bất khả kháng được hai bên thống nhất), Bên B sẽ mất toàn bộ số tiền đặt cọc đã nộp.',
            ),
          ]),
          docBullet([
            docRun(
              'Trường hợp Bên A đơn phương chấm dứt hợp đồng trước hạn trái thỏa thuận, Bên A phải hoàn trả toàn bộ tiền đặt cọc và bồi thường cho Bên B một khoản tương đương số tiền đã đặt cọc.',
            ),
          ]),
          docBullet([
            docRun(
              'Quy trình hoàn cọc khi hết hạn hợp đồng: Khi kết thúc đúng hạn (hoặc báo trước đủ 30 ngày), hai bên kiểm tra hiện trạng tài sản bàn giao và chốt chỉ số điện nước cuối kỳ; Bên A hoàn trả ',
            ),
            docRun('100% tiền đặt cọc', { bold: true }),
            docRun(' cho Bên B (sau khi trừ công nợ/chi phí khắc phục hư hỏng nếu có) trong vòng '),
            docRun('03 ngày làm việc', { bold: true }),
            docRun(' kể từ ngày bàn giao phòng/mặt bằng.'),
          ]),
          docBullet([
            docRun(
              'Xử lý chậm thanh toán: Nếu Bên B chậm thanh toán tiền thuê và chi phí định kỳ quá ',
            ),
            docRun('07 ngày', { bold: true }),
            docRun(
              ' kể từ hạn cuối ngày 05 hàng tháng mà không có lý do chính đáng được Bên A chấp thuận, Bên A có quyền đơn phương chấm dứt hợp đồng, thu hồi lại tài sản cho thuê và cấn trừ công nợ còn thiếu vào tiền đặt cọc.',
            ),
          ]),

          // Điều 7
          docArticleHeading('Điều 7. Điều khoản chung và Hiệu lực hợp đồng'),
          ...article7Bullets,
          spacerPara(),
          createSignatureTable(),
        ],
      },
    ],
  });
}

/**
 * Tạo Buffer file .docx OpenXML thật (dùng cho test / export phía server hoặc Node script).
 */
export async function buildRentalContractDocxBuffer(
  property: ContractPropertyInput,
  settings: ContractSystemSettings = {},
): Promise<Uint8Array> {
  const doc = buildRentalContractDocx(property, settings);
  const arrayBuffer = await Packer.toArrayBuffer(doc);
  return new Uint8Array(arrayBuffer);
}


export async function buildRentalContractDocxBlob(
  property: ContractPropertyInput,
  settings: ContractSystemSettings = {},
): Promise<Blob> {
  const doc = buildRentalContractDocx(property, settings);
  return Packer.toBlob(doc);
}
