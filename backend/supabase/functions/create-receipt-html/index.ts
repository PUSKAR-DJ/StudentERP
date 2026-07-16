import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

Deno.serve(async (req) => {
  try {
    if (req.method !== 'GET') return jsonResponse({ error: 'Method not allowed' }, 405);

    const url = new URL(req.url);
    const receiptId = url.searchParams.get('receipt_id');
    if (!receiptId) return jsonResponse({ error: 'receipt_id query required' }, 400);

    const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Fetch receipt + fee + student details
    const { data: receiptRows, error: rErr } = await adminClient
      .from('fee_receipts')
      .select('id, receipt_no, amount_paid, payment_mode, notes, created_at, fee_id')
      .eq('id', receiptId)
      .single();
    if (rErr || !receiptRows) return jsonResponse({ error: 'Receipt not found' }, 404);

    const feeId = receiptRows.fee_id;

    const { data: feeRow, error: fErr } = await adminClient
      .from('fees')
      .select('id, amount_due, amount_paid as fee_amount_paid, status, session_id, student_id, sessions(year, term)')
      .eq('id', feeId)
      .single();
    if (fErr || !feeRow) return jsonResponse({ error: 'Fee record not found' }, 404);

    const { data: profile, error: pErr } = await adminClient
      .from('profiles')
      .select('full_name, org_user_id')
      .eq('id', feeRow.student_id)
      .single();
    if (pErr) return jsonResponse({ error: 'Student profile fetch failed' }, 500);

    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Receipt ${receiptRows.receipt_no}</title>
<style>
body { font-family: Arial, sans-serif; padding: 24px; }
.header { text-align: center; margin-bottom: 12px }
.table { width: 100%; border-collapse: collapse; margin-top: 12px }
.table td, .table th { border: 1px solid #ddd; padding: 8px }
.total { font-weight: 700 }
.footer { margin-top: 18px; font-size: 12px; color: #444 }
</style>
</head>
<body>
  <div class="header">
    <h2>STUDENT ERP SERVICES</h2>
    <div>OFFICIAL PAYMENT RECEIPT</div>
    <div style="margin-top:8px">Receipt No: ${receiptRows.receipt_no}</div>
    <div>${new Date(receiptRows.created_at).toLocaleString()}</div>
  </div>
  <div>
    <strong>Student:</strong> ${escapeHtml(profile.full_name)} (${escapeHtml(profile.org_user_id)})<br/>
    <strong>Session:</strong> ${escapeHtml(feeRow.sessions?.term + ' ' + feeRow.sessions?.year)}
  </div>

  <table class="table">
    <tr><th>Description</th><th style="text-align:right">Amount (₹)</th></tr>
    <tr><td>Semester Fee (set)</td><td style="text-align:right">${Number(feeRow.amount_due).toFixed(2)}</td></tr>
    <tr><td>Amount Paid (this receipt)</td><td style="text-align:right">${Number(receiptRows.amount_paid).toFixed(2)}</td></tr>
    <tr><td>Amount Paid (total)</td><td style="text-align:right">${Number(feeRow.fee_amount_paid).toFixed(2)}</td></tr>
    <tr class="total"><td>Outstanding Balance</td><td style="text-align:right">${(Number(feeRow.amount_due) - Number(feeRow.fee_amount_paid)).toFixed(2)}</td></tr>
  </table>

  <div class="footer">
    Payment Mode: ${escapeHtml(receiptRows.payment_mode || 'N/A')}<br/>
    Notes: ${escapeHtml(receiptRows.notes || '')}<br/>
    This is a system generated receipt.
  </div>
</body>
</html>`;

    return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html' } });
  } catch (err) {
    return jsonResponse({ error: err.message || 'Unexpected error' }, 500);
  }
});

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
