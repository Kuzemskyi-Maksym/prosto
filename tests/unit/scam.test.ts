import { describe, expect, it } from "vitest";
import { detectScam } from "@/lib/scam";

describe("detectScam flags", () => {
  it.each([
    "Ваша картка заблокована! Терміново назвіть код з SMS для розблокування.",
    "Не зволікайте, повідомте код підтвердження оператору.",
    "Продиктуйте CVV та термін дії картки.",
    "Терміново переказати 5000 грн на картку 0000 0000 0000 0000",
    "Ви виграли 100 000 грн! Перейдіть: https://pryklad-bank-verify.example/win",
    "Your account has been suspended. Immediately confirm your password at http://192.168.0.1/login",
    "Mom, I have a new number. Transfer 300 to this card, don't tell anyone.",
    "Urgent: buy two gift cards and send the code from SMS",
  ])("%s", (t) => expect(detectScam(t).suspicious).toBe(true));
});

describe("detectScam does not flag", () => {
  it.each([
    "Ніколи не повідомляйте код із SMS, PIN-код та CVV. Працівники банку їх не запитують.",
    "Never share your PIN code or password with anyone.",
    "Просимо терміново сплатити борг 1 250,50 грн до 25.01.2027 за реквізитами у квитанції.",
    "Ваш паспорт готовий. Отримати можна в ЦНАП, при собі мати ідентифікаційний код.",
    "Повідомте показники лічильника до 30 числа.",
    "Вкажіть код ЄДРПОУ у призначенні платежу.",
    "Your new card is ready. Please collect it at the branch.",
  ])("%s", (t) => expect(detectScam(t).suspicious).toBe(false));
});
