/**
 * RedactZero 程式化 SEO 落地頁結構化資料
 * 專攻海外英文高商業意圖長尾搜尋流量，驅動 Astro 靜態頁面與 JSON-LD FAQPage Schema。
 */

/** 落地頁預設強調的個資偵測類型 */
export type DefaultPiiFocus = 'ssn' | 'credit_card' | 'email' | 'metadata';

/** 單一痛點項目 */
export interface SeoPainPoint {
  title: string;
  description: string;
}

/** 操作流程步驟 */
export interface SeoStep {
  stepNumber: number;
  title: string;
  description: string;
}

/** 競品對比表格列（對比：一般免費線上 PDF 工具 / Adobe Acrobat Pro / RedactZero） */
export interface SeoComparisonRow {
  feature: string;
  freeOnlineTools: string;
  adobeAcrobat: string;
  redactZero: string;
}

/** 常見問題項目（供頁面渲染與 JSON-LD FAQPage Schema 共用） */
export interface SeoFaq {
  question: string;
  answer: string;
}

/** 單一程式化 SEO 落地頁完整資料介面 */
export interface SeoPageData {
  slug: string;
  /** SEO Title，嚴格控制於 60 字元以內 */
  title: string;
  /** SEO Meta Description，嚴格控制於 155 字元以內 */
  metaDescription: string;
  h1: string;
  heroSubtitle: string;
  painPointTitle: string;
  painPoints: SeoPainPoint[];
  steps: SeoStep[];
  comparisonRows: SeoComparisonRow[];
  faqs: SeoFaq[];
  defaultPiiFocus: DefaultPiiFocus;
}

/**
 * 首批 5 個高商業意圖長尾落地頁資料清單
 */
export const SEO_PAGES: SeoPageData[] = [
  {
    slug: 'redact-ssn-from-pdf',
    title: 'Redact SSN from PDF Offline & Permanently | RedactZero',
    metaDescription:
      'Permanently black out Social Security Numbers from PDFs in your browser. 100% offline with zero uploads, true text destruction, and metadata removal.',
    h1: 'Redact SSN from PDF Permanently — Without Uploading Your File',
    heroSubtitle:
      'Sanitize tax returns, W-2s, pay stubs, and onboarding forms directly inside your browser. RedactZero physically destroys the underlying Social Security Number text layer with 0 bytes ever leaving your device.',
    painPointTitle: 'Why Most PDF Tools Put Your Social Security Number at Risk',
    painPoints: [
      {
        title: 'Cloud PDF Editors Upload Your SSN to Third-Party Servers',
        description:
          'Free online PDF sites require uploading your W-2, 1040, or mortgage packet to remote servers you do not control—creating an unnecessary breach surface for identity theft.',
      },
      {
        title: 'Drawing a Black Rectangle Leaves Your SSN Copy-Pasteable',
        description:
          'Basic PDF viewers and annotation tools only place an opaque box on top of the text. Anyone who drags their cursor, presses Ctrl+A, or runs a PDF parser can still extract your full 9-digit SSN.',
      },
      {
        title: 'Paying $240/Year Just to Hide One Tax Form Makes No Sense',
        description:
          'Adobe Acrobat Pro locks true redaction behind an expensive annual subscription with early cancellation fees—overkill when you just need a safe, permanent way to share sensitive documents.',
      },
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Drop Your PDF Locally',
        description:
          'Drag your W-2, tax return, or HR form into the workbench. The file opens strictly in local browser memory—you can even disconnect Wi-Fi before starting.',
      },
      {
        stepNumber: 2,
        title: 'Auto-Detect or Select Every SSN',
        description:
          'RedactZero scans the document locally for XXX-XX-XXXX patterns and lets you draw manual redaction boxes over partial or handwritten numbers.',
      },
      {
        stepNumber: 3,
        title: 'Permanently Destroy the Underlying Text',
        description:
          'Click Apply Redaction to rasterize redacted pages at high DPI (up to 300 DPI in Pro), burning solid black blocks into pixels and scrubbing all hidden PDF metadata.',
      },
      {
        stepNumber: 4,
        title: 'Verify Zero Leaks & Download',
        description:
          'Review the built-in Security Audit Badge confirming 0 leaked characters and cleared metadata, then save your clean PDF ready for landlords, lenders, or agencies.',
      },
    ],
    comparisonRows: [
      {
        feature: 'File Privacy & Uploads',
        freeOnlineTools: 'Uploads SSN to remote servers',
        adobeAcrobat: 'Local desktop app (cloud sync prompts)',
        redactZero: '100% offline in browser (0 bytes uploaded)',
      },
      {
        feature: 'True Text Destruction',
        freeOnlineTools: 'Often fake black boxes (copy-pasteable)',
        adobeAcrobat: 'Yes (True destructive redaction)',
        redactZero: 'Yes (High-DPI rasterization + audit check)',
      },
      {
        feature: 'Automatic SSN Detection',
        freeOnlineTools: 'Rarely available or paywalled',
        adobeAcrobat: 'Included in Pro tier',
        redactZero: 'Built-in local Auto-PII SSN scanner',
      },
      {
        feature: 'Hidden Metadata Removal',
        freeOnlineTools: 'Usually kept intact',
        adobeAcrobat: 'Requires separate Sanitize step',
        redactZero: 'Automatic on every export',
      },
      {
        feature: 'Pricing',
        freeOnlineTools: 'Ad-supported / watermarks',
        adobeAcrobat: '$239.88/year subscription',
        redactZero: 'Free (up to 3 pages) or $19 lifetime',
      },
    ],
    faqs: [
      {
        question: 'Can someone uncover a redacted SSN from a PDF created by RedactZero?',
        answer:
          'No. Unlike annotation tools that merely draw a black shape over text, RedactZero renders redacted pages into flat high-resolution images with solid black blocks burned in, permanently destroying the underlying text layer. Our built-in verifier also re-parses the output to confirm zero sensitive characters remain.',
      },
      {
        question: 'Is it safe to redact my W-2 or tax return in a web browser?',
        answer:
          'Yes—because RedactZero never uploads your PDF. All parsing, SSN detection, and redaction happen locally on your own CPU using client-side JavaScript. You can verify 0 bytes uploaded in your browser DevTools Network tab or turn on Airplane Mode before dropping your file.',
      },
      {
        question: 'How do I black out only the first 5 digits of an SSN and leave the last 4 visible?',
        answer:
          'Simply drag a manual redaction box over the first five digits while leaving the last four digits uncovered. RedactZero will permanently burn out the covered portion while keeping the remaining digits legible for identity verification.',
      },
      {
        question: 'Does RedactZero work on scanned PDFs of Social Security cards or paper tax forms?',
        answer:
          'Yes. Even if your document is a scanned image without selectable text, you can manually draw redaction boxes over the SSN. RedactZero permanently replaces those pixels with opaque black blocks and strips hidden scanner metadata.',
      },
      {
        question: 'How many pages can I redact for free?',
        answer:
          'You can manually redact PDFs up to 3 pages completely free with no watermarks or account signup. If you need unlimited pages, one-click Auto-PII redaction, batch ZIP export, or 300 DPI print quality, you can unlock RedactZero Pro with a single $19 lifetime pass.',
      },
    ],
    defaultPiiFocus: 'ssn',
  },
  {
    slug: 'redact-bank-statement-pdf',
    title: 'Redact Bank Statement PDF Offline & Safely | RedactZero',
    metaDescription:
      'Hide account numbers, balances, and card details on bank statement PDFs locally. 100% offline redaction that destroys underlying text—zero uploads.',
    h1: 'Redact Bank Statement PDFs Offline — Keep Account Numbers Private',
    heroSubtitle:
      'Need to prove your address or income to a landlord, visa officer, or vendor without exposing your account number, card digits, or private transactions? Permanently scrub bank statement PDFs locally with zero cloud uploads.',
    painPointTitle: 'The Hidden Dangers of Sharing Unredacted Bank Statements',
    painPoints: [
      {
        title: 'Uploading Bank Statements to Free Websites Risks Financial Fraud',
        description:
          'A single bank statement contains your full name, home address, routing/account numbers, and spending patterns. Sending that file to an unknown online PDF server is a major privacy gamble.',
      },
      {
        title: 'Preview & Basic Editors Leave Transactions Searchable',
        description:
          'Many people cover balances or merchant names using shapes in a standard PDF viewer, not realizing recipients can still search, select, or extract the hidden figures underneath.',
      },
      {
        title: 'Multi-Page Statements Are Tedious to Scrub Manually',
        description:
          'Bank and credit card statements repeat your account number, card digits, and personal email across every header and footer—making it easy to miss one occurrence on page 4.',
      },
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Load Your Statement Locally',
        description:
          'Drop your Chase, Bank of America, Wells Fargo, or credit card PDF into RedactZero. Everything stays strictly inside your device memory.',
      },
      {
        stepNumber: 2,
        title: 'Detect Card Numbers & Custom Keywords',
        description:
          'Use local Auto-PII scanning (with Luhn validation to prevent false positives) to flag credit card numbers, emails, and phones, or type your account number as a custom keyword.',
      },
      {
        stepNumber: 3,
        title: 'Mask Balances or Private Line Items',
        description:
          'Draw clean black boxes over specific transaction amounts, merchant descriptions, or ending balances that the recipient does not need to see.',
      },
      {
        stepNumber: 4,
        title: 'Export a Verified, Metadata-Free PDF',
        description:
          'Generate your flattened, permanently redacted bank statement with automatic metadata removal and a local zero-leak verification report.',
      },
    ],
    comparisonRows: [
      {
        feature: 'Financial Data Privacy',
        freeOnlineTools: 'Uploaded to external servers',
        adobeAcrobat: 'Local processing (account login required)',
        redactZero: '100% offline, no account required',
      },
      {
        feature: 'Card Number Validation',
        freeOnlineTools: 'No automatic detection',
        adobeAcrobat: 'Pattern search (manual setup)',
        redactZero: 'Built-in Luhn-verified card scanner',
      },
      {
        feature: 'Custom Account # Keyword Scrub',
        freeOnlineTools: 'Manual box drawing only',
        adobeAcrobat: 'Available in Pro ($240/yr)',
        redactZero: 'Instant multi-keyword detection',
      },
      {
        feature: 'Copy-Paste Leak Prevention',
        freeOnlineTools: 'Often vulnerable to text extraction',
        adobeAcrobat: 'Permanent text removal',
        redactZero: 'Permanent rasterization + leak audit',
      },
      {
        feature: 'Cost',
        freeOnlineTools: 'Free with limits & ads',
        adobeAcrobat: '$19.99/mo annual contract',
        redactZero: 'Free (up to 3 pages) / $19 one-time',
      },
    ],
    faqs: [
      {
        question: 'Is it legal to redact a bank statement for proof of address or rental applications?',
        answer:
          'In most cases, yes—landlords, utilities, and verification services commonly allow you to black out your account number, card digits, and unrelated transactions when a statement is only used as proof of address or income. Always confirm with the requesting institution which fields must remain visible.',
      },
      {
        question: 'Will my redacted bank statement still look crisp and professional when printed?',
        answer:
          'Yes. RedactZero renders redacted pages at 150 DPI for free users (clean for digital sharing) and up to 300 DPI print-ready resolution for Pro users, while keeping unredacted pages sharp and compact in Hybrid Mode.',
      },
      {
        question: 'Can RedactZero automatically find my bank account number on every page?',
        answer:
          'Yes. In addition to automatic Luhn-verified credit card, SSN, email, and phone detection, you can enter your exact bank account or routing number into the Custom Keywords panel to highlight every occurrence across all pages.',
      },
      {
        question: 'Does RedactZero work with password-protected bank statements?',
        answer:
          'If your bank encrypts statements with an open password, unlock or print-to-PDF locally first, then drop the file into RedactZero to permanently destroy sensitive text and scrub metadata completely offline.',
      },
      {
        question: 'How can I be sure my bank statement was never uploaded to the internet?',
        answer:
          'RedactZero runs 100% client-side in your browser. You can load the page, turn off your Wi-Fi or unplug your Ethernet cable, and complete the entire redaction and download process completely offline.',
      },
    ],
    defaultPiiFocus: 'credit_card',
  },
  {
    slug: 'remove-pdf-metadata-offline',
    title: 'Remove PDF Metadata Offline & Privately | RedactZero',
    metaDescription:
      'Strip author names, edit history, software tags, and timestamps from PDF files locally in your browser. 100% offline metadata scrubber—no uploads.',
    h1: 'Remove PDF Metadata Offline — Scrub Hidden Author & Device Info',
    heroSubtitle:
      'Every PDF quietly stores your name, company username, editing software, creation timestamps, and hidden keywords. Strip all PDF metadata cleanly inside your browser without uploading confidential files to the cloud.',
    painPointTitle: 'What Hidden PDF Metadata Quietly Leaks About You',
    painPoints: [
      {
        title: 'Author & Creator Fields Expose Your Real Identity',
        description:
          'Exporting a document from Microsoft Word, Google Docs, or macOS automatically embeds your OS username, real name, or corporate license details inside the PDF header.',
      },
      {
        title: 'Timestamps & Software Tags Reveal Internal Workflows',
        description:
          'CreationDate, ModificationDate, Producer, and Creator tags show exactly when a contract, proposal, or whistleblower document was drafted, revised, and which tools were used.',
      },
      {
        title: 'Online Metadata Cleaners Defeat the Purpose of Privacy',
        description:
          'Uploading a confidential legal brief, M&A deck, or anonymous submission to a free cloud metadata remover hands the uncleaned file—metadata and all—to a third-party server.',
      },
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Open Your PDF Locally',
        description:
          'Drop one or more PDF files into RedactZero. Files are parsed entirely in browser memory with zero network transmission.',
      },
      {
        stepNumber: 2,
        title: 'Optional: Redact Visible Sensitive Text',
        description:
          'Need to hide names, emails, or addresses inside the document too? Draw boxes or run Auto-PII detection before exporting—or leave the page visuals completely untouched.',
      },
      {
        stepNumber: 3,
        title: 'Wipe All Hidden Metadata Fields',
        description:
          'RedactZero rebuilds a clean PDF container via pdf-lib and forcibly clears Title, Author, Subject, Keywords, Creator, Producer, CreationDate, and ModificationDate.',
      },
      {
        stepNumber: 4,
        title: 'Confirm Clean Output & Download',
        description:
          'The built-in Security Audit Badge re-inspects the exported file locally to verify Metadata Cleared = True before you share it.',
      },
    ],
    comparisonRows: [
      {
        feature: 'Zero-Upload Guarantee',
        freeOnlineTools: 'No (requires server upload)',
        adobeAcrobat: 'Local desktop app',
        redactZero: '100% offline in browser (0 bytes sent)',
      },
      {
        feature: 'Fields Scrubbed',
        freeOnlineTools: 'Often leaves Producer/Creator tags',
        adobeAcrobat: 'Full Sanitize Document feature',
        redactZero: 'Wipes Title, Author, Creator, Producer & Dates',
      },
      {
        feature: 'Combined Visual Redaction',
        freeOnlineTools: 'Separate tool required',
        adobeAcrobat: 'Available in Pro tier',
        redactZero: 'Built-in true redaction + metadata wipe',
      },
      {
        feature: 'Post-Export Verification',
        freeOnlineTools: 'None (trust on faith)',
        adobeAcrobat: 'Manual Properties inspection',
        redactZero: 'Automated local audit verification badge',
      },
      {
        feature: 'Pricing',
        freeOnlineTools: 'Ad-heavy / file size caps',
        adobeAcrobat: '$239.88/year',
        redactZero: 'Free (up to 3 pages) / $19 lifetime',
      },
    ],
    faqs: [
      {
        question: 'Which PDF metadata fields does RedactZero remove?',
        answer:
          'RedactZero clears all standard PDF document info dictionary fields, including Title, Author, Subject, Keywords, Creator, Producer, CreationDate, and ModificationDate, by writing your pages into a freshly constructed clean PDF container.',
      },
      {
        question: 'Will removing PDF metadata alter the visual layout or fonts of my document?',
        answer:
          'No. If you only want to strip metadata without drawing any redaction boxes, RedactZero preserves your original page vector quality and layout in Hybrid Mode while wiping all hidden document properties.',
      },
      {
        question: 'Why shouldn’t I use a free online PDF metadata remover?',
        answer:
          'When you use a server-based metadata cleaner, your original file—including your author name, company info, and confidential contents—is uploaded over the internet and stored temporarily on someone else’s servers. RedactZero eliminates that risk by running 100% offline in your browser.',
      },
      {
        question: 'Can I batch-remove metadata from dozens of PDFs at once?',
        answer:
          'Yes. RedactZero Pro ($19 one-time pass) unlocks unlimited pages and multi-file batch processing with one-click ZIP export, making it ideal for legal discovery, journalists, and compliance teams.',
      },
    ],
    defaultPiiFocus: 'metadata',
  },
  {
    slug: 'black-out-text-in-pdf-permanently',
    title: 'Black Out Text in PDF Permanently Offline | RedactZero',
    metaDescription:
      'Truly black out text in PDFs without fake black boxes. High-DPI rasterization destroys hidden text so nobody can copy-paste it. 100% offline tool.',
    h1: 'Black Out Text in PDF Permanently — Stop Fake Black Box Leaks',
    heroSubtitle:
      'Covering sensitive text with a black rectangle in a regular PDF editor is a notorious security trap. RedactZero permanently burns out redacted areas at high resolution and proves zero hidden text remains—100% offline.',
    painPointTitle: 'Why "Fake Redaction" Causes High-Profile Data Leaks',
    painPoints: [
      {
        title: 'Ctrl+C Still Copies Text Under Standard Black Shapes',
        description:
          'Court filings, government reports, and corporate contracts leak every year because someone drew a black highlight or shape over text without removing the underlying PDF text stream.',
      },
      {
        title: 'Recipients Can Simply Delete the Black Box Layer',
        description:
          'In many free PDF editors, a black rectangle is just an annotation object sitting on top of the page. Opening the file in any PDF editor lets someone click and delete the box in two seconds.',
      },
      {
        title: 'Most Tools Never Verify Whether Text Was Actually Destroyed',
        description:
          'Even after exporting, you are left guessing whether sensitive emails, names, or clauses are still lurking inside the PDF source code or hidden metadata.',
      },
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Load Your PDF in Offline Mode',
        description:
          'Drag your contract, HR record, or medical document into RedactZero. Processing happens strictly on your machine with zero uploads.',
      },
      {
        stepNumber: 2,
        title: 'Highlight Everything You Want Destroyed',
        description:
          'Draw exact redaction boxes over paragraphs, names, or tables—or use Auto-PII detection to catch hidden emails, phone numbers, SSNs, and card numbers automatically.',
      },
      {
        stepNumber: 3,
        title: 'Flatten & Burn Out Underlying Text',
        description:
          'RedactZero rasterizes redacted pages onto an offscreen canvas at high DPI, permanently replacing the covered area with solid black pixels and stripping all metadata.',
      },
      {
        stepNumber: 4,
        title: 'Pass the Automated Leak Audit',
        description:
          'Before you download, RedactZero re-parses the new PDF and extracts all text to prove 0 redacted characters survived—giving you verifiable peace of mind.',
      },
    ],
    comparisonRows: [
      {
        feature: 'Survives Ctrl+A / Copy-Paste Test',
        freeOnlineTools: 'Frequently fails (fake black boxes)',
        adobeAcrobat: 'Passes (True Redaction)',
        redactZero: 'Guaranteed pass (destructive rasterization)',
      },
      {
        feature: 'Can Black Boxes Be Deleted Later?',
        freeOnlineTools: 'Often removable annotation layers',
        adobeAcrobat: 'No (permanently applied)',
        redactZero: 'No (burned into flat pixels)',
      },
      {
        feature: 'Automated Post-Redaction Audit',
        freeOnlineTools: 'Not available',
        adobeAcrobat: 'Manual check required',
        redactZero: 'Built-in zero-leak text extraction audit',
      },
      {
        feature: 'Offline / Local Privacy',
        freeOnlineTools: 'Requires cloud upload',
        adobeAcrobat: 'Desktop install required',
        redactZero: 'Instant browser app, 0 bytes uploaded',
      },
      {
        feature: 'Price',
        freeOnlineTools: 'Free with privacy trade-offs',
        adobeAcrobat: '$239.88/year',
        redactZero: 'Free (up to 3 pages) / $19 lifetime',
      },
    ],
    faqs: [
      {
        question: 'How is RedactZero different from drawing a black box in Preview or Word?',
        answer:
          'Drawing a black rectangle only hides the text visually; the original characters remain selectable in the PDF text layer and can be copied into Notepad. RedactZero performs true destructive redaction by rasterizing redacted pages into flat images with solid opaque blocks burned in, physically erasing the underlying text.',
      },
      {
        question: 'How can I double-check that my blacked-out text is truly gone?',
        answer:
          'RedactZero automatically runs a local Security Verifier after generating your file, re-extracting all text and metadata to confirm zero leaked terms. You can also open the downloaded PDF and try pressing Ctrl+A or Ctrl+F for any redacted word—nothing will be found.',
      },
      {
        question: 'What is Hybrid Mode vs. Full Flatten Mode?',
        answer:
          'In Hybrid Mode, only the pages containing redactions are rasterized to destroy hidden text, while untouched pages keep their original crisp vector text and smaller file size. Full Flatten Mode rasterizes every page in the PDF for maximum sanitization.',
      },
      {
        question: 'Can I permanently black out email addresses and phone numbers across a long contract?',
        answer:
          'Yes. RedactZero includes a built-in Auto-PII detector that scans locally for email addresses, phone numbers, SSNs, credit cards, and custom keywords so you do not miss a single mention buried in footnotes.',
      },
      {
        question: 'Does permanent redaction add any watermark to my PDF?',
        answer:
          'Never. Even on the free tier (up to 3 pages), your exported PDF has zero watermarks and zero branding—just clean, permanent black redactions.',
      },
    ],
    defaultPiiFocus: 'email',
  },
  {
    slug: 'adobe-acrobat-redact-alternative',
    title: 'Adobe Acrobat Redact Alternative — $19 Once | RedactZero',
    metaDescription:
      'Ditch the $240/year Adobe Acrobat Pro subscription just to redact PDFs. Get true offline redaction, auto-PII detection, and metadata scrubbing for $19.',
    h1: 'The $19 Lifetime Adobe Acrobat Redact Alternative — 100% Offline',
    heroSubtitle:
      'Stop paying $239.88 every year just to access Adobe Acrobat Pro’s Redact tool. RedactZero delivers true destructive PDF redaction, local Auto-PII scanning, and automatic metadata removal right in your browser—no bloated installer, no recurring subscription.',
    painPointTitle: 'Why Professionals Are Switching Away from Adobe Acrobat Pro',
    painPoints: [
      {
        title: '$240/Year Subscription Trap for One Essential Feature',
        description:
          'Adobe locks permanent redaction out of Acrobat Reader and Acrobat Standard—forcing you into Acrobat Pro at $19.99/month with an annual commitment and steep early cancellation fees.',
      },
      {
        title: 'Bloated 1GB+ Desktop Installers & Mandatory Account Sign-Ins',
        description:
          'Installing Creative Cloud background updaters, logging into an Adobe ID, and navigating cluttered menus just to redact a 5-page contract wastes time on every machine you use.',
      },
      {
        title: 'Cheap Online Alternatives Sacrifice Confidentiality',
        description:
          'Many people look for free Acrobat alternatives only to find web tools that upload client PDFs to remote servers or apply fake black boxes that fail legal and compliance checks.',
      },
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Launch Instantly — Zero Downloads Required',
        description:
          'Open RedactZero in Chrome, Edge, Safari, or Firefox on Windows, Mac, or Linux. No Creative Cloud daemon, no account signup, and 0 bytes uploaded.',
      },
      {
        stepNumber: 2,
        title: 'Run Local Auto-PII or Manual Redaction',
        description:
          'Automatically locate SSNs, Luhn-verified credit card numbers, emails, phone numbers, and custom keywords—or drag manual boxes over signatures and clauses.',
      },
      {
        stepNumber: 3,
        title: 'Apply True Destructive Redaction & Sanitize',
        description:
          'Destroy underlying text layers at up to 300 DPI and automatically wipe all hidden PDF metadata in one single click.',
      },
      {
        stepNumber: 4,
        title: 'Keep Your $19 Lifetime Pass Forever',
        description:
          'Test free on documents up to 3 pages. When you need unlimited pages, batch ZIP export, and 300 DPI output, pay $19 once—saving over $220 in year one alone.',
      },
    ],
    comparisonRows: [
      {
        feature: 'Pricing Model',
        freeOnlineTools: 'Freemium / ads / file limits',
        adobeAcrobat: '$239.88/year (annual contract)',
        redactZero: 'Free (3 pages) or $19 Lifetime Pass',
      },
      {
        feature: 'True Permanent Redaction',
        freeOnlineTools: 'Inconsistent (often fake boxes)',
        adobeAcrobat: 'Yes (Pro tier only)',
        redactZero: 'Yes (High-DPI rasterization + audit)',
      },
      {
        feature: '100% Offline & Zero Uploads',
        freeOnlineTools: 'No (server-side processing)',
        adobeAcrobat: 'Desktop app with cloud sign-in',
        redactZero: 'Yes (client-side, works without Wi-Fi)',
      },
      {
        feature: 'Auto-PII Detection (SSN / Card / Email)',
        freeOnlineTools: 'Rarely included',
        adobeAcrobat: 'Pattern search in Pro',
        redactZero: 'Built-in local Auto-PII engine',
      },
      {
        feature: 'Setup & Footprint',
        freeOnlineTools: 'Browser upload',
        adobeAcrobat: '1GB+ installer + background services',
        redactZero: 'Instant web app, works on Mac/Win/Linux',
      },
    ],
    faqs: [
      {
        question: 'Does RedactZero truly match Adobe Acrobat Pro’s permanent redaction security?',
        answer:
          'Yes. RedactZero performs true destructive redaction by rasterizing redacted pages at high DPI (up to 300 DPI in Pro) with solid opaque blocks burned directly into the image, completely eliminating the underlying text layer, and automatically stripping all PDF metadata.',
      },
      {
        question: 'Is the $19 Lifetime Pass really a one-time payment with no recurring fees?',
        answer:
          'Yes. Pay $19 once via our secure checkout to receive a license key that unlocks unlimited pages, one-click Auto-PII redaction, batch multi-file ZIP export, and 300 DPI print resolution—with no recurring subscription or cancellation penalties.',
      },
      {
        question: 'Can I use RedactZero on both Mac and Windows without installing software?',
        answer:
          'Yes. Because RedactZero runs natively inside modern browsers via client-side Web APIs, it works identically on macOS, Windows, Linux, and Chromebooks without requiring admin rights or bulky desktop installers.',
      },
      {
        question: 'What if my firm requires strict offline handling for client PDFs?',
        answer:
          'RedactZero was built specifically for zero-trust workflows. Your PDF files never touch our servers—0 bytes are uploaded. You can even disconnect from the internet after loading the app and redact confidential legal, medical, or financial PDFs completely air-gapped.',
      },
      {
        question: 'How does the automated Security Audit compare to Adobe’s Sanitize feature?',
        answer:
          'In Adobe Acrobat Pro, redacting and sanitizing metadata are separate steps that are easy to forget. RedactZero automatically scrubs all metadata on every export and runs a post-export text extraction audit to prove zero redacted strings survived.',
      },
    ],
    defaultPiiFocus: 'ssn',
  },
];

/**
 * 依 slug 取得對應的 SEO 落地頁資料
 */
export function getSeoPageBySlug(slug: string): SeoPageData | undefined {
  return SEO_PAGES.find((page) => page.slug === slug);
}
