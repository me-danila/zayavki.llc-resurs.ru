import { expect, test } from "bun:test";
import Excel from "exceljs";
import { orderSchema, type SizSession } from "../lib/siz";
import { makeSizOrder } from "../services/sizXlsx";

const session: SizSession = {
  mode: "demo", sites: [{ id: "har", name: "Харампур" }], initiator: "Инженер МТО Вицко Д.С.",
  staff: [
    { id: "1", name: "Первый", position: "Механик" },
    { id: "2", name: "Второй", position: "Водитель" },
  ],
};
const shoes = { product: "Зимняя обувь", quantity: 2, size: "49", previous: "", notes: "Впервые" };
const suit = { product: "Летний костюм", quantity: 1, size: "52-54", height: "182-188", previous: "2025-11-02", notes: "=1+1" };
const order = { requestNo: "007/26", siteId: "har", employees: [
  { id: "1", items: [shoes, suit] },
  { id: "2", items: [shoes] },
] };

test("СИЗ: количество, размер, рост, дата и уникальность сотрудников", () => {
  for (const invalid of [{ ...shoes, quantity: 3 }, { ...shoes, size: "35" },
    { ...suit, height: "" }, { ...suit, size: "42" }, { ...suit, product: "Куртка" }]) {
    expect(orderSchema.safeParse({ ...order, employees: [{ ...order.employees[0], items: [invalid] }] }).success).toBe(false);
  }
  for (const previous of ["2025-02-29", "2099-12-01"]) {
    expect(orderSchema.safeParse({ ...order, employees: [{ ...order.employees[0], items: [{ ...suit, previous }] }] }).success).toBe(false);
  }
  expect(orderSchema.safeParse({ ...order, employees: [...order.employees, order.employees[0]] }).success).toBe(false);
});

test("СИЗ: сводка, группировка, формат даты и текст примечания в Excel", async () => {
  const { summary, filename, file } = await makeSizOrder(orderSchema.parse(order), session);
  expect(summary).toContain("№ 007/26 от");
  expect(summary).toContain("Инициатор: Инженер МТО Вицко Д.С.");
  expect(filename).toBe("Заявка 007_26 (Харампур).xlsx");
  expect(summary.split("\n\n").slice(1)).toEqual([
    "Спецодежда на:\n1. Первый, Механик\n2. Второй, Водитель",
    "Всего по заявке:\nЗимняя обувь — 4\nЛетний костюм — 1",
  ]);
  const book = new Excel.Workbook();
  await book.xlsx.load(file);
  const sheet = book.getWorksheet("Заявка")!;
  expect(sheet.getCell("B4").alignment.wrapText).toBe(true);
  expect(sheet.getRow(4).height).toBeGreaterThanOrEqual(32);
  expect(sheet.getCell("B3").value).toBe("ЗАЯВКА № 007/26 - Харампур");
  expect(sheet.getCell("D8").value).toBe("Инженер МТО Вицко Д.С.");
  expect(sheet.getCell("C12").master.address).toBe("C11");
  expect(sheet.getCell("B13").value).toBe(2);
  expect(sheet.getCell("D13").value).toBe("Водитель");
  expect(sheet.getCell("G12").value).toBe("52-54 / 182-188");
  expect(sheet.getCell("H11").value).toBeNull();
  expect(sheet.getCell("I11").value).toBe("Впервые");
  expect(sheet.getCell("H13").value).toBeNull();
  expect(sheet.getCell("I13").value).toBe("Впервые");
  expect(sheet.getCell("H12").value).toEqual(new Date("2025-11-02"));
  expect(sheet.getCell("H12").numFmt).toBe("dd.mm.yy");
  expect(sheet.getCell("I12").value).toBe("=1+1");
  expect(sheet.getCell("G13").value).toBe("49");
});

test("СИЗ: номер обязателен, сохраняет буквы и ведущие нули", () => {
  for (const requestNo of [undefined, "", "   ", "12\n34", "1".repeat(41)]) {
    expect(orderSchema.safeParse({ ...order, requestNo }).success).toBe(false);
  }
  expect(orderSchema.parse({ ...order, requestNo: " СП003 " }).requestNo).toBe("СП003");
});
