import { balanceOf, getSettings, spentOf, squadOf } from './auctionHelpers.js';

function resultData(league, teams, players) {
  const mappedTeams = (teams || []).map((t) => ({
    team: t,
    players: squadOf(players, t.id).slice().sort((a, b) => b.price - a.price),
    spent: spentOf(players, t.id),
    balance: balanceOf(league, players, t.id),
  }));
  const unsold = (players || [])
    .filter((p) => p.status !== 'sold')
    .sort((a, b) => a.no - b.no);
  const sold = (players || []).filter((p) => p.status === 'sold');
  return {
    teams: mappedTeams,
    unsold,
    soldCount: sold.length,
    total: sold.reduce((a, p) => a + Number(p.price || 0), 0),
  };
}

const fileBase = (league) =>
  (league?.name || 'auction').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') + '-results';
const dateText = () => new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const rs = (n) => 'Rs. ' + Math.round(n || 0).toLocaleString('en-IN');

export async function downloadExcel(league, teams, players) {
  const XLSX = await import('xlsx');
  const d = resultData(league, teams, players);
  const s = getSettings(league);
  const wb = XLSX.utils.book_new();
  const sheet = (rows, widths) => {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = widths.map((w) => ({ wch: w }));
    return ws;
  };

  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [
        [league.name + ' — Auction results'],
        [`Generated ${dateText()}`],
        [],
        ['Team', 'Players bought', 'Amount spent (₹)', 'Balance left (₹)', 'Purse (₹)'],
        ...d.teams.map((x) => [x.team.name, x.players.length, x.spent, x.balance, s.purse]),
        [],
        ['Total', d.soldCount, d.total],
      ],
      [28, 15, 18, 18, 14]
    ),
    'Summary'
  );

  XLSX.utils.book_append_sheet(
    wb,
    sheet(
      [
        ['Team', 'Player no.', 'Player', 'Role', 'Batting', 'Bowling', 'Base price (₹)', 'Sold for (₹)'],
        ...d.teams.flatMap((x) =>
          x.players.map((p) => [
            x.team.name,
            p.no,
            p.name,
            p.role,
            p.bat || '',
            p.bowl && p.bowl !== 'None' ? p.bowl : '',
            p.base,
            p.price,
          ])
        ),
      ],
      [24, 10, 26, 15, 16, 18, 14, 14]
    ),
    'All sold players'
  );

  const used = new Set(['Summary', 'All sold players', 'Unsold']);
  d.teams.forEach((x) => {
    let name = x.team.name.replace(/[\[\]\:\*\?\/\\]/g, '').slice(0, 31) || x.team.short;
    while (used.has(name)) name = name.slice(0, 28) + '_' + used.size;
    used.add(name);
    XLSX.utils.book_append_sheet(
      wb,
      sheet(
        [
          [x.team.name],
          [
            `${plural(x.players.length, 'player')} · spent ₹${x.spent.toLocaleString(
              'en-IN'
            )} · balance ₹${x.balance.toLocaleString('en-IN')}`,
          ],
          [],
          ['#', 'Player no.', 'Player', 'Role', 'Batting', 'Bowling', 'Base price (₹)', 'Sold for (₹)'],
          ...x.players.map((p, i) => [
            i + 1,
            p.no,
            p.name,
            p.role,
            p.bat || '',
            p.bowl && p.bowl !== 'None' ? p.bowl : '',
            p.base,
            p.price,
          ]),
          [],
          ['', '', 'Total', '', '', '', '', x.spent],
        ],
        [5, 10, 26, 15, 16, 18, 14, 14]
      ),
      name
    );
  });

  if (d.unsold.length) {
    XLSX.utils.book_append_sheet(
      wb,
      sheet(
        [
          ['Player no.', 'Player', 'Role', 'Base price (₹)', 'Status'],
          ...d.unsold.map((p) => [p.no, p.name, p.role, p.base, p.status]),
        ],
        [10, 26, 15, 14, 12]
      ),
      'Unsold'
    );
  }

  XLSX.writeFile(wb, fileBase(league) + '.xlsx');
}

// Redraws a logo as PNG. jsPDF turns the see-through parts of WebP images black.
async function logoToPng(src) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  const scale = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

export async function downloadPDF(league, teams, players) {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const d = resultData(league, teams, players);
  const logos = await Promise.all(
    d.teams.map((x) => (x.team.logo ? logoToPng(x.team.logo).catch(() => null) : null))
  );
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  const rgb = (hex) => {
    const h = (hex || '#2f80ed').replace('#', '');
    return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16) || 0);
  };

  doc.setFillColor(4, 41, 27);
  doc.rect(0, 0, W, 86, 'F');
  doc.setTextColor(198, 243, 107);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(league.name, M, 40);
  doc.setTextColor(236, 247, 239);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Auction results · ${plural(d.soldCount, 'player')} sold · ${rs(d.total)} spent · ${dateText()}`,
    M,
    62
  );

  autoTable(doc, {
    startY: 106,
    margin: { left: M, right: M },
    theme: 'grid',
    head: [['Team', 'Players', 'Spent', 'Balance left']],
    body: d.teams.map((x) => [x.team.name, x.players.length, rs(x.spent), rs(x.balance)]),
    headStyles: { fillColor: [4, 41, 27], textColor: [198, 243, 107] },
    styles: { fontSize: 10 },
    columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
  });

  d.teams.forEach((x, teamIndex) => {
    let y = doc.lastAutoTable.finalY + 28;
    if (y > doc.internal.pageSize.getHeight() - 120) {
      doc.addPage();
      y = 50;
    }
    const c = rgb(x.team.color);
    doc.setFillColor(...c);
    doc.rect(M, y - 14, 6, 20, 'F');
    let nameX = M + 14;
    if (logos[teamIndex]) {
      try {
        doc.addImage(logos[teamIndex], 'PNG', nameX, y - 16, 22, 22);
        nameX += 28;
      } catch {
        // ignore bad logo
      }
    }
    doc.setTextColor(20, 20, 20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(x.team.name, nameX, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(90, 90, 90);
    doc.text(
      `${plural(x.players.length, 'player')} · spent ${rs(x.spent)} · balance ${rs(x.balance)}`,
      W - M,
      y,
      { align: 'right' }
    );
    autoTable(doc, {
      startY: y + 10,
      margin: { left: M, right: M },
      theme: 'striped',
      head: [['#', 'No.', 'Player', 'Role', 'Base', 'Sold for']],
      body: x.players.length
        ? x.players.map((p, i) => [i + 1, '#' + p.no, p.name, p.role, rs(p.base), rs(p.price)])
        : [['', '', 'No players bought', '', '', '']],
      foot: x.players.length ? [['', '', 'Total', '', '', { content: rs(x.spent), styles: { halign: 'right' } }]] : undefined,
      headStyles: { fillColor: c, textColor: [255, 255, 255] },
      footStyles: { fillColor: [240, 240, 240], textColor: [20, 20, 20] },
      styles: { fontSize: 10 },
      columnStyles: {
        0: { cellWidth: 26 },
        1: { cellWidth: 44 },
        4: { halign: 'right' },
        5: { halign: 'right', fontStyle: 'bold' },
      },
    });
  });

  if (d.unsold.length) {
    let y = doc.lastAutoTable.finalY + 28;
    if (y > doc.internal.pageSize.getHeight() - 120) {
      doc.addPage();
      y = 50;
    }
    doc.setTextColor(20, 20, 20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(`Unsold / not auctioned (${d.unsold.length})`, M, y);
    autoTable(doc, {
      startY: y + 10,
      margin: { left: M, right: M },
      theme: 'grid',
      head: [['No.', 'Player', 'Role', 'Base']],
      body: d.unsold.map((p) => ['#' + p.no, p.name, p.role, rs(p.base)]),
      headStyles: { fillColor: [120, 120, 120] },
      styles: { fontSize: 10 },
      columnStyles: { 3: { halign: 'right' } },
    });
  }

  const pages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(140, 140, 140);
    doc.text(
      `SportsaalBid · ${league.name} · page ${i} of ${pages}`,
      W / 2,
      doc.internal.pageSize.getHeight() - 20,
      { align: 'center' }
    );
  }
  doc.save(fileBase(league) + '.pdf');
}

export function downloadCsv(league, teams, players) {
  const rows = [['No', 'Player', 'Role', 'Team', 'Base price', 'Sold price']];
  (teams || []).forEach((t) =>
    squadOf(players, t.id).forEach((p) =>
      rows.push([p.no, p.name, p.role, t.name, p.base, p.price])
    )
  );
  const csv = rows
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = (league?.name || 'auction').replace(/\W+/g, '-') + '-results.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
