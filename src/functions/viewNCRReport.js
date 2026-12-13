import crossfireLogo from '../../images/Crossfire Logo - no bkgd.png';

// Shared report formatting helpers.
function displayValue(value) {
    if (value === null || value === undefined || value === '') {
        return 'N/A';
    }

    return value;
}

function displayYesNo(value) {
    if (
        value === true ||
        String(value).trim().toLowerCase() === 'yes'
    ) {
        return 'Yes';
    }

    if (
        value === false ||
        String(value).trim().toLowerCase() === 'no'
    ) {
        return 'No';
    }

    return displayValue(value);
}

function escapeReportText(value) {
    return String(displayValue(value)).replace(
        /[&<>"']/g,
        character => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[character]
    );
}

function getCloseoutSections(record) {
    const operations = record?.operations;
    const finalReview = record?.finalReview;
    const sections = [];

    if (operations) {
        const decisions = {
            'return-rework': 'Return to Supplier for Rework',
            'return-replacement': 'Return to Supplier for Replacement',
            'rework-in-house': 'Rework In-House',
            'scrap-in-house': 'Scrap In-House',
            'defer-engineering': 'Defer for HBC Engineering Review'
        };

        const fields = [
            ['Preliminary Decision', decisions[operations.purchasingDecision] || operations.purchasingDecision],
            ['Was a CAR Raised?', displayYesNo(operations.carRaised)],
            ['Follow-up Required?', displayYesNo(operations.followUpRequired)],
            ['Operations Manager', operations.operationsManagerName],
            ['Operations Sign-off Date', operations.operationsManagerDate]
        ];

        if (operations.carRaised === 'yes') {
            fields.push(['CAR Number', operations.carNumber]);
        }

        if (operations.followUpRequired === 'yes') {
            fields.push(
                ['Follow-up Type', operations.followUpType],
                ['Expected Date', operations.expectedDate]
            );
        }

        sections.push({ title: 'Purchasing / Operations', fields });
    }

    if (finalReview) {
        const fields = [
            ['Re-Inspected Acceptable?', displayYesNo(finalReview.reinspectedAcceptable)],
            ['Inspector’s Name', finalReview.inspectorName],
            ['Inspection Date', finalReview.inspectionDate],
            ['NCR Closed?', displayYesNo(finalReview.ncrClosed)],
            ['Quality Department Sign-off', finalReview.qualityDepartment],
            ['Closure Date', finalReview.closureDate]
        ];

        if (finalReview.reinspectedAcceptable === 'no') {
            fields.push(['New NCR Number', finalReview.newNcrNumber]);
        }

        sections.push({ title: 'Final Review', fields });
    }

    return sections;
}

// Open a read-only report preview without modifying the database.
export function viewNCRReport(record, options = {}) {
    if (!record) {
        return;
    }

    const previewWindow = window.open('about:blank', '_blank');

    if (!previewWindow) {
        window.alert(
            'Please allow pop-ups for this website to view the report.'
        );
        return;
    }

    previewWindow.opener = null;

    const inspector = { ...record, ...record.qualityInspector };
    const review = record.engineering || {};
    const showEngineering = options.showEngineering ??
        (inspector.engineeringRequired === true ||
            String(inspector.engineeringRequired).trim().toLowerCase() === 'yes');
    const employeeName = options.employeeName ?? inspector.employeeId;
    const process = inspector.processApplicable;
    const processName = ({
        'supplier-rec-insp': 'Supplier / Receiving Inspection',
        'wip-production-order': 'WIP / Production Order'
    })[process] || displayValue(process);
    const closeoutSections = getCloseoutSections(record);

    const viewLabel = options.viewLabel || (showEngineering
        ? 'Engineer'
        : 'Quality Inspector');

    const logoUrl = new URL(
        crossfireLogo,
        window.location.href
    ).href;

    const text = value => escapeReportText(value);

    const field = (label, value, fullWidth = false) => `
        <div class="report-field ${fullWidth ? 'full-width' : ''}">
            <div class="field-label">${text(label)}</div>
            <div class="field-value">${text(value)}</div>
        </div>
    `;

    const section = (number, title, content) => `
        <section class="report-section">
            <div class="section-header">
                <span class="section-number">${number}</span>
                <h2>${text(title)}</h2>
            </div>
            <div class="field-grid">${content}</div>
        </section>
    `;

    const yesNoValue = value => {
        if (value === true) return 'yes';
        if (value === false) return 'no';

        return String(value ?? '').trim().toLowerCase();
    };

    const choices = (label, value, options) => {
        const selected = String(value ?? '').trim().toLowerCase();

        return `
            <div class="report-field full-width">
                <div class="field-label">${text(label)}</div>
                <div class="choice-list">
                    ${options.map(([optionValue, labelText]) => `
                        <span class="choice">
                            <span class="choice-box">
                                ${selected === optionValue ? '✓' : ''}
                            </span>
                            ${text(labelText)}
                        </span>
                    `).join('')}
                </div>
                ${!selected
                    ? '<div class="not-recorded">Not recorded</div>'
                    : ''}
            </div>
        `;
    };

    const notificationRequired = yesNoValue(
        review.customerNotificationRequired
    );

    const drawingUpdateRequired = yesNoValue(
        review.drawingUpdateRequired
    );

    const engineeringSections = showEngineering
        ? `
            ${section(
                '05',
                'Engineering Disposition',
                choices(
                    'Review by CF Engineering',
                    review.engineeringDisposition,
                    [
                        ['use-as-is', 'Use As Is'],
                        ['repair', 'Repair'],
                        ['rework', 'Rework'],
                        ['scrap', 'Scrap']
                    ]
                ) +
                field(
                    'Sequence of Work Steps',
                    review.dispositionInstructions,
                    true
                )
            )}

            ${section(
                '06',
                'Customer Notification',
                choices(
                    'Does the customer require notification?',
                    notificationRequired,
                    [['yes', 'Yes'], ['no', 'No']]
                ) +
                (notificationRequired === 'yes'
                    ? field(
                        'Message to Customer',
                        review.customerMessage,
                        true
                    )
                    : '')
            )}

            ${section(
                '07',
                'Drawing Revision',
                choices(
                    'Does the drawing require updating?',
                    drawingUpdateRequired,
                    [['yes', 'Yes'], ['no', 'No']]
                ) +
                (drawingUpdateRequired === 'yes'
                    ? field(
                        'Original Revision',
                        review.originalRevisionNumber
                    ) +
                    field(
                        'Updated Revision',
                        review.updatedRevisionNumber
                    ) +
                    field(
                        'Revision Date',
                        review.revisionDate
                    )
                    : '')
            )}

            ${section(
                '08',
                'Engineering Approval',
                field('Engineer ID', review.engineerId) +
                field('Engineering Date', review.engineeringDate) +
                field(
                    'Approval / Signature',
                    review.engineeringApproval,
                    true
                )
            )}
        `
        : '';

    previewWindow.document.open();

    previewWindow.document.write(`
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">

            <meta
                name="viewport"
                content="width=device-width, initial-scale=1.0"
            >

            <title>
                ${text(record.ncrNumber)} — NCR Report Preview
            </title>

            <style>
                * {
                    box-sizing: border-box;
                }

                body {
                    margin: 0;
                    background: #525659;
                    color: #263746;
                    font-family: Arial, sans-serif;
                    line-height: 1.4;
                }

                .toolbar {
                    position: sticky;
                    top: 0;
                    z-index: 10;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    flex-wrap: wrap;
                    gap: 14px;
                    min-height: 64px;
                    padding: 12px 24px;
                    background: #303438;
                    color: white;
                    box-shadow: 0 2px 8px #0003;
                }

                .toolbar-title {
                    font-size: 14px;
                    font-weight: bold;
                    overflow-wrap: anywhere;
                }

                .toolbar-subtitle {
                    margin-top: 3px;
                    color: #cbd2d8;
                    font-size: 11px;
                }

                .toolbar-actions {
                    display: flex;
                    align-items: center;
                    gap: 14px;
                }

                .preview-label {
                    color: #d3dbe2;
                    font-size: 12px;
                }

                .print-button {
                    padding: 9px 22px;
                    border: 0;
                    border-radius: 5px;
                    background: #e8eef5;
                    color: #193b59;
                    font: inherit;
                    font-size: 13px;
                    font-weight: bold;
                    cursor: pointer;
                }

                .print-button:hover {
                    background: white;
                }

                .print-button:focus-visible {
                    outline: 3px solid #8ebeff;
                    outline-offset: 3px;
                }

                .preview-message {
                    max-width: 860px;
                    margin: 18px auto 0;
                    padding: 12px 18px;
                    border-radius: 5px;
                    background: #e8eef5;
                    color: #193b59;
                    font-size: 13px;
                }

                .preview-area {
                    padding: 28px 20px 48px;
                }

                .document {
                    width: 100%;
                    max-width: 860px;
                    min-height: 1050px;
                    margin: 0 auto;
                    padding: 38px 42px;
                    background: white;
                    box-shadow: 0 4px 22px #0005;
                }

                .document-header {
                    display: flex;
                    align-items: flex-start;
                    justify-content: space-between;
                    gap: 24px;
                    padding-bottom: 20px;
                    border-bottom: 3px solid #193b59;
                }

                .header-text {
                    flex: 1;
                    min-width: 0;
                }

                .eyebrow {
                    color: #607386;
                    font-size: 10px;
                    font-weight: bold;
                    letter-spacing: 1.8px;
                }

                h1 {
                    margin: 9px 0 7px;
                    color: #193b59;
                    font-size: 25px;
                    line-height: 1.2;
                }

                .document-subtitle {
                    margin: 0;
                    color: #6b7885;
                    font-size: 11px;
                }

                .logo {
                    display: block;
                    width: 150px;
                    max-width: 30%;
                    height: auto;
                    object-fit: contain;
                }

                .document-summary {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    flex-wrap: wrap;
                    gap: 12px;
                    padding: 15px 0;
                    border-bottom: 1px solid #dce2e8;
                }

                .ncr-number {
                    color: #193b59;
                    font-size: 18px;
                    font-weight: bold;
                    overflow-wrap: anywhere;
                }

                .summary-right {
                    display: flex;
                    align-items: center;
                    flex-wrap: wrap;
                    gap: 12px;
                    font-size: 11px;
                }

                .status {
                    padding: 4px 10px;
                    border: 1px solid #cbd5df;
                    border-radius: 20px;
                    color: #193b59;
                    font-weight: bold;
                }

                .report-section {
                    margin-top: 22px;
                }

                .section-header {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    margin-bottom: 13px;
                    padding-bottom: 7px;
                    border-bottom: 1px solid #cbd5df;
                }

                .section-number {
                    color: #7a8c9d;
                    font-size: 11px;
                    font-weight: bold;
                }

                h2 {
                    margin: 0;
                    color: #193b59;
                    font-size: 14px;
                    font-weight: bold;
                }

                .field-grid {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 12px 16px;
                }

                .report-field {
                    min-width: 0;
                }

                .full-width {
                    grid-column: 1 / -1;
                }

                .field-label {
                    margin-bottom: 4px;
                    color: #607386;
                    font-size: 10px;
                    font-weight: bold;
                }

                .field-value {
                    padding: 5px 8px;
                    border: 1px solid #e1e6eb;
                    border-radius: 3px;
                    background: #f5f7f9;
                    color: #263746;
                    font-size: 12px;
                    line-height: 1.35;
                    white-space: pre-wrap;
                    overflow-wrap: anywhere;
                }

                .choice-list {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 12px 24px;
                    padding: 4px 0;
                }

                .choice {
                    display: inline-flex;
                    align-items: center;
                    gap: 7px;
                    font-size: 12px;
                }

                .choice-box {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    width: 15px;
                    height: 15px;
                    border: 1px solid #7d8fa0;
                    color: #193b59;
                    font-size: 12px;
                    font-weight: bold;
                }

                .not-recorded {
                    margin-top: 4px;
                    color: #6b7885;
                    font-size: 11px;
                }

                .document-footer {
                    display: flex;
                    justify-content: space-between;
                    flex-wrap: wrap;
                    gap: 10px;
                    margin-top: 32px;
                    padding-top: 12px;
                    border-top: 1px solid #cbd5df;
                    color: #71808d;
                    font-size: 10px;
                }

                @media (max-width: 600px) {
                    .toolbar {
                        padding: 12px 16px;
                    }

                    .preview-area {
                        padding: 16px 10px;
                    }

                    .document {
                        min-height: auto;
                        padding: 24px;
                    }

                    .document-header {
                        gap: 12px;
                    }

                    h1 {
                        font-size: 21px;
                    }

                    .field-grid {
                        grid-template-columns: 1fr;
                    }
                }
                @page { margin: 12mm; }
                @media print {
                    body { background: white; }
                    .toolbar, .preview-message { display: none !important; }
                    .preview-area { padding: 0; }
                    .document { width: 100%; max-width: none; min-height: 0; padding: 0; box-shadow: none; }
                    .field-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
                    .section-header { break-after: avoid; }
                    .report-field { break-inside: avoid; }
                    * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
                }
            </style>
        </head>

        <body>
            <header class="toolbar">
                <div>
                    <div class="toolbar-title">
                        ${text(record.ncrNumber)} — NCR Report
                    </div>

                    <div class="toolbar-subtitle">
                        Document preview · ${text(viewLabel)}
                    </div>
                </div>

                <div class="toolbar-actions">
                    <span class="preview-label">Read-only</span>

                    <button
                        id="print-report"
                        class="print-button"
                        type="button"
                    >
                        Print / Save as PDF
                    </button>
                </div>
            </header>

            <div
                id="print-message"
                class="preview-message"
                role="status"
                aria-live="polite"
                hidden
            ></div>

            <div class="preview-area">
                <main class="document">
                    <header class="document-header">
                        <div class="header-text">
                            <div class="eyebrow">
                                QUALITY MANAGEMENT
                            </div>

                            <h1>Non-Conformance Report</h1>

                            <p class="document-subtitle">
                                CrossFire Canada · Document No. OPS-00011
                            </p>
                        </div>

                        <img
                            class="logo"
                            src="${text(logoUrl)}"
                            alt="Crossfire"
                        >
                    </header>

                    <div class="document-summary">
                        <div class="ncr-number">
                            ${text(record.ncrNumber)}
                        </div>

                        <div class="summary-right">
                            <span>${text(viewLabel)} view</span>

                            <span class="status">
                                ${text(record.status)}
                            </span>
                        </div>
                    </div>

                    ${section(
                        '01',
                        'Report Information',
                        field('NCR Number', record.ncrNumber) +
                        field('Date Created', record.dateCreated) +
                        field('Quality Inspector', employeeName)
                    )}

                    ${section(
                        '02',
                        'Supplier & Product Information',
                        field('Supplier', inspector.supplier) +
                        field('Product ID / SAP Number', inspector.productId) +
                        field(
                            'PO / Production Number',
                            inspector.poOrProdNum ??
                            inspector.referenceNumber
                        ) +
                        field(
                            'Sales Order Number',
                            inspector.salesOrderNumber
                        ) +
                        field(
                            'Previous NCR Number',
                            inspector.previousNcrNumber
                        ) +
                        field(
                            'Item Description',
                            inspector.itemDescription,
                            true
                        )
                    )}

                    ${section(
                        '03',
                        'Defect Information',
                        field(
                            'Item Marked Nonconforming',
                            displayYesNo(inspector.itemMarkedNonconforming)
                        ) +
                        field(
                            'Quantity Received',
                            inspector.quantityReceived
                        ) +
                        field(
                            'Quantity Defective',
                            inspector.quantityDefective
                        ) +
                        field(
                            'Defect Description',
                            inspector.defectDescription,
                            true
                        )
                    )}

                    ${section(
                        '04',
                        'Engineering Review Requirement',
                        field(
                            'Process Applicable',
                            processName
                        ) +
                        field(
                            'Engineering Review Required?',
                            displayYesNo(inspector.engineeringRequired)
                        )
                    )}

                    ${engineeringSections}
                    ${closeoutSections.map(({ title, fields }, index) => section(
                        String((showEngineering ? 9 : 5) + index).padStart(2, '0'),
                        title,
                        fields.map(([label, value]) => field(label, value)).join('')
                    )).join('')}
                    <footer class="document-footer">
                        <span>CrossFire Canada · OPS-00011</span>
                        <span>Read-only report preview</span>
                    </footer>
                </main>
            </div>
        </body>
        </html>
    `);

    previewWindow.document.close();

    const printButton = previewWindow.document.getElementById(
        'print-report'
    );

    // Open the browser print dialog (including Save as PDF).
    printButton.addEventListener('click', () => {
        previewWindow.focus();
        previewWindow.print();
    });
}