/**
 * Menu.gs — เมนูในชีต มีไว้สำหรับติดตั้ง/ซ่อมชีตเท่านั้น
 * การใช้งานประจำวันทำผ่านลิงก์ Web App (WebApp.gs + FormUi.html)
 */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('MOM')
    .addItem('⚙ ตั้งค่าเริ่มต้น (สร้าง/ซ่อมชีต)', 'setupSheets')
    .addToUi();
}
