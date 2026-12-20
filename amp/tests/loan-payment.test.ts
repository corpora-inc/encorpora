import test from "node:test";
import assert from "node:assert/strict";
import { checkTemplate } from "./fixtures/regents-check";
import { gradeAnswer } from "../src/math/engine";
import { loanPayment } from "../src/math/loan-payment-practice";

test("loan payment split replays each question and accepts exact cents", () => {
  const variants = ["interest", "principal", "balance"];
  checkTemplate("loan-payment-split", { variants, axes: { target: variants } });
});

test("each payment covers interest before reducing the debt", () => {
  for (let i = 0; i < 100; i++) {
    const seed = String(i);
    const { problem: interest } = loanPayment.generate(seed, {
      target: "interest",
    });
    const { problem: principal } = loanPayment.generate(seed, {
      target: "principal",
    });
    const { problem: balance } = loanPayment.generate(seed, {
      target: "balance",
    });
    const [start, rate, payment] = interest.public.prompt
      .match(/[\d.]+(?= dollars|%)/g)!
      .map(Number) as [number, number, number];
    const cents = (s: string) => Math.round(Number(s) * 100);
    const afterOne = start * 100 + start * rate - payment * 100;
    assert.equal(
      cents(interest.answer) + cents(principal.answer),
      payment * 100,
    );
    assert.equal(afterOne - cents(principal.answer), cents(balance.answer));
    assert.ok(cents(interest.answer) < start * rate);
    assert.equal(gradeAnswer(interest, String((start * rate) / 100)), false);
    assert.equal(gradeAnswer(balance, Number(balance.answer).toFixed(2)), true);
  }
});
