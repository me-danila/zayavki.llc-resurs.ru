import Excel from "exceljs";
import { join } from "node:path";
import type { SizOrder, SizSession } from "../lib/siz";
import { todayMsk } from "../lib/dates";

export async function makeSizOrder(order: SizOrder, session: SizSession) {
  const book = new Excel.Workbook();
  await book.xlsx.readFile(join(import.meta.dir, "siz-template.xlsx"));
  const sheet = book.getWorksheet("Заявка")!;
  const date = todayMsk();
  const site = session.sites.find(s => s.id === order.siteId)!.name;
  sheet.getCell("B3").value = `ЗАЯВКА № ${order.requestNo} - ${site}`;
  sheet.getCell("D6").value = new Date(date);
  sheet.getCell("D6").numFmt = "dd.mm.yyyy";
  sheet.getCell("D7").value = site;
  sheet.getCell("D8").value = session.initiator;

  const totals = new Map<string, number>();
  const recipients: string[] = [];
  let rowIndex = 11;
  for (const [index, employee] of order.employees.entries()) {
    const person = session.staff.find(p => p.id === employee.id)!;
    recipients.push(`${index + 1}. ${person.name}, ${person.position}`);
    const start = rowIndex;
    for (const item of employee.items) {
      totals.set(item.product, (totals.get(item.product) ?? 0) + item.quantity);
      const row = sheet.getRow(rowIndex++);
      const values = [index + 1, person.name, person.position, item.product, item.quantity,
        "height" in item ? `${item.size} / ${item.height}` : item.size,
        item.previous ? new Date(item.previous) : null, item.notes];
      values.forEach((value, i) => {
        const cell = row.getCell(i + 2);
        cell.style = { ...sheet.getRow(11).getCell(i + 2).style };
        cell.value = value;
      });
      row.getCell(9).alignment = { vertical: "middle", wrapText: true };
      row.getCell(8).numFmt = "dd.mm.yy";
      const lines = item.notes.split("\n").reduce(
        (count, line) => count + Math.max(1, Math.ceil(line.length / 14)), 0);
      row.height = Math.min(409, Math.max(38, 16 * lines));
    }
    if (rowIndex - start > 1) {
      for (const col of [2, 3, 4]) sheet.mergeCells(start, col, rowIndex - 1, col);
    }
  }
  sheet.pageSetup.printTitlesRow = "10:10";
  const summary = [
    `Заявка на СИЗ № ${order.requestNo} от ${date.split("-").reverse().join(".")}`,
    `Участок: ${site}`,
    `Инициатор: ${session.initiator}`,
    "",
    "Спецодежда на:",
    ...recipients,
    "",
    "Всего по заявке:",
    ...Array.from(totals, ([name, qty]) => `${name} — ${qty}`),
  ].join("\n");
  const filename = `Заявка ${order.requestNo} (${site}).xlsx`.replace(/[\\/:*?"<>|]/g, "_");
  return { filename, summary, file: Buffer.from(await book.xlsx.writeBuffer()) };
}
