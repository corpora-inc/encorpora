import { bars } from "./discrete-visual";
import { document, worked, type FinanceTask } from "./financial-algebra-kit";

export const reports: FinanceTask[] = [
  {
    id: "fa-chart-scale",
    skill: "fa-reports",
    title: "Did the bill grow as fast as the bars?",
    goal: "Compare the ratio of displayed bar lengths with the actual percent increase.",
    reason: "Explain why subtracting the axis baseline changes a ratio.",
    opening:
      "A bar’s displayed length represents the amount above the axis starting value, called its baseline. When a chart cuts off the bottom, two similar amounts can produce very different visible lengths.",
    bridge:
      "Bills of 100 and 110 dollars rise by 10%. Start the bars at 90 and their visible lengths represent 10 and 20 dollars. The second bar looks twice as long even though the bill rose by only a tenth.",
    method: [
      "Subtract the chart’s starting value from both bills and divide the second visible length by the first.",
      "For the actual percent increase, divide the change in the bills by the entire first bill and multiply by 100.",
    ],
    rule: "For amounts $a<b$ and baseline $c<a$, the visible ratio is $(b-c)/(a-c)$. The actual increase relative to the first bill is $(b-a)/a$ for $a>0$.",
    pitfalls: [
      "A vertical scale beginning above zero can exaggerate a change in bar lengths. Read the tick marks before making a ratio claim.",
      "A ratio of three means three times as long. It describes an increase of twice the original length.",
    ],
    coach:
      "Move the baseline back to zero without changing either bill. Ask which numerical comparison stays fixed.",
    video:
      "Rebuild a cropped chart from the two bills, then restore the hidden bottom segment and compare the ratios.",
    targets: ["factor", "percent"],
    make(r, alt) {
      const old = r(2, 12) * 100,
        ratio = r(2, 5),
        extra = (r(2, 7) * old) / 100,
        base = old - extra,
        now = base + extra * ratio,
        rate = ((now - old) * 100) / old;
      return {
        prompt:
          `A chart compares monthly bills of ${old} dollars and ${now} dollars, in that order. Its bars start at ${base} dollars. ` +
          (alt
            ? "What is the actual percent increase in the bill?"
            : "How many times as long as the first visible bar is the second visible bar?"),
        answer: alt ? rate : ratio,
        label: alt ? "Percent" : "Factor",
        figure: undefined,
        hint: `Subtract ${base} from each bill to find bar lengths. Keep ${old} as the base for the actual percent increase.`,
        explanation: [
          `The two visible lengths represent $${old}-${base}=${extra}$ and $${now}-${base}=${now - base}$ dollars.`,
          `The bar length ratio is $${now - base}/${extra}=${ratio}$. The bill itself increased by $${now}-${old}=${now - old}$ dollars.`,
          `Relative to the full first bill, that is $${now - old}/${old}\\times100=${rate}$ percent. A zero baseline makes bar lengths proportional to the bills.`,
        ],
        walkthrough: bars(
          "Dollars represented by bar length",
          [
            ["Crop 1", extra],
            ["Crop 2", now - base],
            ["Full 1", old],
            ["Full 2", now],
          ],
          [
            "Subtract the baseline from the first bill.",
            "Subtract the same baseline from the second.",
            "Use zero as the starting point instead.",
            "The two full bars show the actual relative change.",
          ],
        ),
      };
    },
  },
  {
    id: "fa-trend-fit",
    skill: "fa-reports",
    title: "Which line fits the cost data?",
    document: true,
    goal: "Fit a linear cost model to three equally spaced observations.",
    reason:
      "Interpret the slope and intercept and check a prediction against an observation.",
    opening:
      "A fitted line summarizes a trend even when the data points do not lie on one line. The least-squares line minimizes the sum of squared vertical differences between recorded and predicted amounts.",
    bridge:
      "Jobs lasting 1, 2 and 3 hours cost 30, 45 and 70 dollars. The endpoints give a slope of 20 dollars per hour. The fitted line goes through the average point, 2 hours and 145 divided by 3 dollars. It passes above the recorded middle cost.",
    method: [
      "Check that there are exactly three equally spaced inputs. In that case, subtract the first cost from the last and divide by the change in hours.",
      "Average the costs for the fitted value at the middle time. Move along the line by the slope times the change in hours to predict another value.",
    ],
    rule: "For three inputs $x-h,x,x+h$, the least-squares slope is $(y_3-y_1)/(2h)$ because the middle input has zero deviation from the mean. The line passes through $(x,\\bar y)$, so the intercept is $\\bar y-mx$ for slope $m$.",
    pitfalls: [
      "The recorded middle point need not lie on the fitted line. Its predicted cost is the mean here.",
      "The endpoint shortcut depends on exactly three equally spaced input values. Other data need a full regression calculation.",
    ],
    coach:
      "Raise only the middle recorded cost by 9 dollars. Ask why the slope stays the same but the fitted line rises by 3.",
    video:
      "Plot three job costs at equal time steps. Draw a line with the endpoint slope and slide it through the mean point.",
    targets: ["slope", "intercept"],
    make(r, alt) {
      const h = r(2, 4),
        x = r(6, 14),
        m = r(13, 44),
        b = r(26, 95),
        err = r(2, 9),
        mid = b + m * x,
        a = b + m * (x - h) + err,
        c = b + m * (x + h) + err,
        y = mid - 2 * err;
      return worked(
        `The table gives job costs in dollars for times from ${x - h} to ${x + h} hours at equal steps of ${h} hours. Fit the least-squares line predicting cost from hours.`,
        alt
          ? [
              "What cost in dollars does the line predict at zero hours?",
              b,
              "Dollars",
            ]
          : [
              "How much does predicted cost rise per additional hour?",
              m,
              "Dollars per hour",
            ],
        alt
          ? `Average the three costs to locate the fitted line at ${x} hours. Find the slope from ${x - h} to ${x + h} hours, then work back to zero hours.`
          : `The time steps are both ${h} hours. Divide the change in cost from ${a} to ${c} dollars by the full change in time from ${x - h} to ${x + h} hours.`,
        [
          `The slope is $(${c}-${a})/(${x + h}-${x - h})=${m}$ dollars per hour.`,
          `The data average $${x}$ hours and $(${a}+${y}+${c})/3=${mid}$ dollars. The fitted line goes through that average point.`,
          `The intercept is $${mid}-${x}\\times${m}=${b}$ dollars. That is a model estimate outside the observed times, so it may differ from a real minimum charge.`,
        ],
        "Recorded and fitted costs",
        ["Hours", "Actual", "Fitted"],
        [
          [String(x - h), a, a - err],
          [String(x), y, mid],
          [String(x + h), c, c - err],
        ],
        [
          "Use the endpoint change over the full time span.",
          "The fitted middle value is the average cost.",
        ],
        document(
          "Recorded jobs",
          ["Job", "Hours", "Dollars"],
          [
            ["First", x - h, a],
            ["Next", x, y],
            ["Last", x + h, c],
          ],
        ),
      );
    },
  },
  {
    id: "fa-survey-weight",
    skill: "fa-reports",
    title: "Whose opinion does the survey represent?",
    goal: "Reweight group results to match the customer population.",
    reason: "Explain which sampling problems a weighted estimate can address.",
    opening:
      "A survey may deliberately ask equal numbers of people from two groups of different sizes. If each group is sampled representatively, its response rate can estimate that group’s population rate. Combining groups requires the actual population shares.",
    bridge:
      "Half a sample comes from each of two branches. Approval is 80% in the first and 40% in the second, so sample approval is 60%. If three quarters of customers use the first branch, estimated customer approval is $0.75(80)+0.25(40)=70$ percent.",
    method: [
      "Compute each group’s share of the customer base. Use those shares to weight the corresponding approval rates.",
      "Compare with the average using the survey’s group shares. Reweighting can adjust group proportions while leaving bias within a group unresolved.",
    ],
    rule: "For population fraction $w$ in group one and approval rates $a,b$, the population estimate is $wa+(1-w)b$. Equal sample sizes instead give an unweighted sample mean $(a+b)/2$.",
    pitfalls: [
      "Equal numbers surveyed do not imply equal numbers in the population.",
      "A voluntary poll may miss dissatisfied or busy customers within each group. Correct group weights alone cannot repair that.",
    ],
    coach:
      "Ask why a random sample from each group is helpful even after the group sizes are known.",
    video:
      "Show equal survey blocks. Resize them to match population shares while their within-group approval fractions stay fixed.",
    targets: ["population", "gap"],
    make(r, alt) {
      const w = r(6, 9) * 10,
        b = r(1, 4) * 10,
        a = b + r(1, 5) * 10,
        mean = (a + b) / 2,
        estimate = (w * a + (100 - w) * b) / 100;
      return worked(
        `A bank randomly surveys equal numbers from its two customer groups. Among mobile users ${a}% approve of a proposal. Among other customers ${b}% approve. Mobile users are ${w}% of all customers. Use the reported group rates as estimates.`,
        alt
          ? [
              "How many percentage points higher is the population-weighted estimate than the approval rate in the sample?",
              estimate - mean,
              "Percentage points",
            ]
          : [
              "What percent of all customers are estimated to approve?",
              estimate,
              "Percent",
            ],
        `Use ${w}% for the mobile group’s weight in the population. The sample instead gives the two groups equal weight.`,
        [
          `Equal sample sizes give a sample approval rate of $(${a}+${b})/2=${mean}$ percent.`,
          `Of every 100 customers, ${w} use mobile banking. Estimated approvals are $${w}\\times${a}/100=${(w * a) / 100}$ and $${100 - w}\\times${b}/100=${((100 - w) * b) / 100}$ across the two groups.`,
          `Together that is ${estimate}% approval, or $${estimate}-${mean}=${estimate - mean}$ percentage points above the sample rate.`,
        ],
        "Estimated approvals per hundred",
        ["Group", "Size", "Rate", "Yes"],
        [
          ["Mobile", w, a + "%", (w * a) / 100],
          ["Other", 100 - w, b + "%", ((100 - w) * b) / 100],
          ["All", 100, estimate + "%", estimate],
        ],
        [
          "Represent the population by one hundred customers.",
          "Use each group’s own approval rate.",
          "Add the counts of estimated approvals.",
        ],
      );
    },
  },
];
