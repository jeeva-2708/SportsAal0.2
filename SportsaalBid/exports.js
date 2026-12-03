// Final results downloads: Excel (.xlsx) and PDF, team by team with the players each team bought.
// Libraries load only when a download is clicked.
const LIBS = {
  xlsx: "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
  jspdf: "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js",
  autotable: "https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js",
};
const loaded = {};
function loadScript(url) {
  if (!loaded[url]) loaded[url] = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = url; s.onload = res; s.onerror = () => { delete loaded[url]; rej(new Error("Couldn't load the download tool — check your internet connection.")); };
    document.head.appendChild(s);
  });
  return loaded[url];
}

function resultData() {
  const teams = DB.teams.map((t) => ({
    team: t,
    players: squadOf(t).slice().sort((a, b) => b.price - a.price),
    spent: spent(t), balance: balance(t),
  }));
  const unsold = DB.players.filter((p) => p.status !== "sold").sort((a, b) => a.no - b.no);
  const sold = DB.players.filter((p) => p.status === "sold");
  return { teams, unsold, soldCount: sold.length, total: sold.reduce((a, p) => a + p.price, 0) };
}
const fileBase = () => (DB.league.name || "auction").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") + "-results";
const dateText = () => new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const rs = (n) => "Rs. " + Math.round(n || 0).toLocaleString("en-IN"); // the PDF's built-in font has no ₹ sign

async function downloadExcel() {
  await loadScript(LIBS.xlsx);
  const d = resultData(), s = settings();
  const wb = XLSX.utils.book_new();
  const sheet = (rows, widths) => { const ws = XLSX.utils.aoa_to_sheet(rows); ws["!cols"] = widths.map((w) => ({ wch: w })); return ws; };

  XLSX.utils.book_append_sheet(wb, sheet([
    [DB.league.name + " — Auction results"], [`Generated ${dateText()}`], [],
    ["Team", "Players bought", "Amount spent (₹)", "Balance left (₹)", "Purse (₹)"],
    ...d.teams.map((x) => [x.team.name, x.players.length, x.spent, x.balance, s.purse]),
    [], ["Total", d.soldCount, d.total],
  ], [28, 15, 18, 18, 14]), "Summary");

  XLSX.utils.book_append_sheet(wb, sheet([
    ["Team", "Player no.", "Player", "Role", "Batting", "Bowling", "Base price (₹)", "Sold for (₹)"],
    ...d.teams.flatMap((x) => x.players.map((p) => [x.team.name, p.no, p.name, p.role, p.bat || "", p.bowl && p.bowl !== "None" ? p.bowl : "", p.base, p.price])),
  ], [24, 10, 26, 15, 16, 18, 14, 14]), "All sold players");

  const used = new Set(["Summary", "All sold players", "Unsold"]);
  d.teams.forEach((x) => {
    let name = x.team.name.replace(/[\[\]\:\*\?\/\\]/g, "").slice(0, 31) || x.team.short;
    while (used.has(name)) name = name.slice(0, 28) + "_" + used.size;
    used.add(name);
    XLSX.utils.book_append_sheet(wb, sheet([
      [x.team.name], [`${plural(x.players.length, "player")} · spent ₹${x.spent.toLocaleString("en-IN")} · balance ₹${x.balance.toLocaleString("en-IN")}`], [],
      ["#", "Player no.", "Player", "Role", "Batting", "Bowling", "Base price (₹)", "Sold for (₹)"],
      ...x.players.map((p, i) => [i + 1, p.no, p.name, p.role, p.bat || "", p.bowl && p.bowl !== "None" ? p.bowl : "", p.base, p.price]),
      [], ["", "", "Total", "", "", "", "", x.spent],
    ], [5, 10, 26, 15, 16, 18, 14, 14]), name);
  });

  if (d.unsold.length) XLSX.utils.book_append_sheet(wb, sheet([
    ["Player no.", "Player", "Role", "Base price (₹)", "Status"],
    ...d.unsold.map((p) => [p.no, p.name, p.role, p.base, p.status]),
  ], [10, 26, 15, 14, 12]), "Unsold");

  XLSX.writeFile(wb, fileBase() + ".xlsx");
}

async function downloadPDF() {
  await loadScript(LIBS.jspdf);
  await loadScript(LIBS.autotable);
  const d = resultData();
  const doc = new window.jspdf.jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth(), M = 40;
  const rgb = (hex) => { const h = (hex || "#2f80ed").replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16) || 0); };

  doc.setFillColor(4, 41, 27); doc.rect(0, 0, W, 86, "F");
  doc.setTextColor(198, 243, 107); doc.setFont("helvetica", "bold"); doc.setFontSize(20);
  doc.text(DB.league.name, M, 40);
  doc.setTextColor(236, 247, 239); doc.setFontSize(11); doc.setFont("helvetica", "normal");
  doc.text(`Auction results · ${plural(d.soldCount, "player")} sold · ${rs(d.total)} spent · ${dateText()}`, M, 62);

  doc.autoTable({
    startY: 106, margin: { left: M, right: M }, theme: "grid",
    head: [["Team", "Players", "Spent", "Balance left"]],
    body: d.teams.map((x) => [x.team.name, x.players.length, rs(x.spent), rs(x.balance)]),
    headStyles: { fillColor: [4, 41, 27], textColor: [198, 243, 107] }, styles: { fontSize: 10 },
    columnStyles: { 1: { halign: "center" }, 2: { halign: "right" }, 3: { halign: "right" } },
  });

  d.teams.forEach((x) => {
    let y = doc.lastAutoTable.finalY + 28;
    if (y > doc.internal.pageSize.getHeight() - 120) { doc.addPage(); y = 50; }
    const c = rgb(x.team.color);
    doc.setFillColor(...c); doc.rect(M, y - 14, 6, 20, "F");
    let nameX = M + 14;
    if (x.team.logo) { try { doc.addImage(x.team.logo, "PNG", nameX, y - 16, 22, 22); nameX += 28; } catch {} }
    doc.setTextColor(20, 20, 20); doc.setFont("helvetica", "bold"); doc.setFontSize(14);
    doc.text(x.team.name, nameX, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(90, 90, 90);
    doc.text(`${plural(x.players.length, "player")} · spent ${rs(x.spent)} · balance ${rs(x.balance)}`, W - M, y, { align: "right" });
    doc.autoTable({
      startY: y + 10, margin: { left: M, right: M }, theme: "striped",
      head: [["#", "No.", "Player", "Role", "Base", "Sold for"]],
      body: x.players.length ? x.players.map((p, i) => [i + 1, "#" + p.no, p.name, p.role, rs(p.base), rs(p.price)]) : [["", "", "No players bought", "", "", ""]],
      foot: x.players.length ? [["", "", "Total", "", "", rs(x.spent)]] : undefined,
      headStyles: { fillColor: c, textColor: [255, 255, 255] }, footStyles: { fillColor: [240, 240, 240], textColor: [20, 20, 20] },
      styles: { fontSize: 10 }, columnStyles: { 0: { cellWidth: 26 }, 1: { cellWidth: 44 }, 4: { halign: "right" }, 5: { halign: "right", fontStyle: "bold" } },
    });
  });

  if (d.unsold.length) {
    let y = doc.lastAutoTable.finalY + 28;
    if (y > doc.internal.pageSize.getHeight() - 120) { doc.addPage(); y = 50; }
    doc.setTextColor(20, 20, 20); doc.setFont("helvetica", "bold"); doc.setFontSize(14);
    doc.text(`Unsold / not auctioned (${d.unsold.length})`, M, y);
    doc.autoTable({
      startY: y + 10, margin: { left: M, right: M }, theme: "grid",
      head: [["No.", "Player", "Role", "Base"]],
      body: d.unsold.map((p) => ["#" + p.no, p.name, p.role, rs(p.base)]),
      headStyles: { fillColor: [120, 120, 120] }, styles: { fontSize: 10 }, columnStyles: { 3: { halign: "right" } },
    });
  }

  const pages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(140, 140, 140);
    doc.text(`SportsaalBid · ${DB.league.name} · page ${i} of ${pages}`, W / 2, doc.internal.pageSize.getHeight() - 20, { align: "center" });
  }
  doc.save(fileBase() + ".pdf");
}

// Wire any [data-dl="xlsx|pdf"] buttons on the page.
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-dl]");
  if (!b || !DB.ready) return;
  const label = b.textContent;
  b.disabled = true; b.textContent = "Preparing…";
  try { await (b.dataset.dl === "pdf" ? downloadPDF() : downloadExcel()); }
  catch (err) { toast(err.message || "Download failed", "warn"); }
  b.disabled = false; b.textContent = label;
});
