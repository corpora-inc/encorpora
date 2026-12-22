import type { ProblemMethod } from "./problem-lessons";

/** The lesson of each task added from the released tests. The principle is
 * the general fact its method rests on. */
type TaskMethod = ProblemMethod & { principle: string };

const prismPrinciple =
  "The sides of a right prism unroll into one rectangle. In general, a right prism with base perimeter $P$, base area $B$ and height $h$ has lateral area $L = Ph$ and total surface area $S = Ph + 2B$.";

const inequalityPrinciple =
  "A pair $(x, y)$ is a solution of an inequality when putting in both numbers makes it true. It is a solution of a system when it makes every inequality in the system true.";
const growthPrinciple =
  "A linear function changes by equal amounts over equal steps of $x$. An exponential function changes by equal factors over equal steps of $x$. Its factor is a positive number other than 1: more than 1 increases a positive value, and less than 1 decreases it.";
const dilationPrinciple =
  "A dilation with center at the origin and scale factor $k > 0$ has the rule $(x, y) \\to (kx, ky)$. Every length is multiplied by $k$.";
const likePrinciple =
  "Terms are alike when they have the same letters with the same powers. Like terms are added by adding their coefficients, the numbers in front.";

const trendPrinciple =
  "A line $y = mx + b$ has slope $m$ and $y$-intercept $b$. A linear model of data is a line close to the points. Its value at an $x$ is a prediction, not a certain result.";
const countPrinciple =
  "Every value of the data is in the display once. So the number in a group is the sum of its dots or bars, and its part of the data is that sum divided by the number of all the values.";
const meetPrinciple =
  "A pair $(x, y)$ is a solution of a system when it makes every equation true. On a graph, the solutions are the points that all the graphs share.";
const areaPrinciple =
  "If every length of a figure is multiplied by $k > 0$, its area is multiplied by $k^2$. This is true for every shape.";

const discriminantPrinciple =
  "The equation $ax^2 + bx + c = 0$, with $a \\ne 0$, has discriminant $D = b^2 - 4ac$. It has two real solutions when $D > 0$, one when $D = 0$ and none when $D < 0$. With integer coefficients, the solutions are rational exactly when $D$ is a perfect square.";
const quadraticDataPrinciple =
  "A point $(p, q)$ is on the graph of $f$ exactly when $f(p) = q$. Three facts of this kind settle the three numbers of a quadratic $ax^2 + bx + c$.";
const summaryPrinciple =
  "The mean is the sum of the values divided by how many there are. The median is the middle value in order, or the mean of the two middle values. The mode is the most common value. The range is the greatest value minus the least.";
const spreadPrinciple =
  "Adding the same number to every value moves the mean and the median by that number. It leaves the range and the standard deviation unchanged. The standard deviation is the square root of the mean of the squared distances from the mean.";
const proportionPrinciple =
  "Two quantities are proportional when $y = kx$ for one fixed number $k$. Then $\\frac{y}{x} = k$ for every $x \\ne 0$, and the graph is a straight line through the origin.";
const rulePrinciple =
  "A rule pairs each first number with one second number. It is the rule of a table when it gives the second number in every row.";
const linePrinciple =
  "A line that is not vertical has the equation $y = mx + b$. Its slope is $m = \\frac{y_2 - y_1}{x_2 - x_1}$ for any two of its points, and it crosses the $y$-axis at $(0, b)$.";
const fractionPrinciple =
  "For $d \\ne 0$, $\\frac{a}{d} + \\frac{b}{d} = \\frac{a + b}{d}$. For $c \\ne 0$ and $d \\ne 0$, $\\frac{ac}{dc} = \\frac{a}{d}$. The new expression equals the old one wherever the old one is defined.";
const rootPrinciple =
  "For $x > 0$ and positive integers $n$ and $p$, $\\sqrt[n]{x^p} = x^{\\frac{p}{n}}$. Exponents add in a product of powers with the same base, $x^r \\cdot x^s = x^{r + s}$. They multiply in a power of a power, $(x^r)^s = x^{rs}$.";
const gridPrinciple =
  "Points with the same $y$-coordinate lie on one horizontal line, and their distance is the difference of their $x$-coordinates, taken as positive. Points with the same $x$-coordinate lie on one vertical line, and their distance is found from the $y$-coordinates in the same way.";

export const testGapMethods: Record<string, TaskMethod> = {
  "prism-total-dimensions": {
    goal: "Find the total surface area of a rectangular prism from its dimensions.",
    intuition:
      "Surface area is the area of all the outside faces together. Picture a box 5 long, 3 wide and 4 tall. Its four sides unroll into one rectangle. That rectangle is as long as the distance around the base, $5 + 3 + 5 + 3 = 16$, and it is 4 tall. The base and the top are left to add.",
    method: [
      "Find the distance around the base, called its perimeter. Multiply it by the height. This gives the area of the four sides.",
      "Find the area of the base. Double it, because the top matches the base.",
      "Add the two results.",
    ],
    watch:
      "Count the base and the top. The perimeter times the height covers only the sides.",
    principle: prismPrinciple,
  },
  "triangle-prism-total": {
    goal: "Find the total surface area of a triangular prism from its drawn dimensions.",
    intuition:
      "A triangular prism has two equal triangles and three rectangles. The three rectangles unroll into one long rectangle. Its length is the distance around the triangle. Then the two triangles are left to add.",
    method: [
      "Add the three sides of the triangle to get its perimeter, the distance around it.",
      "Multiply the perimeter by the length of the prism. This gives the area of the three rectangles.",
      "Find the area of one triangle: half of its base times its height. Double it and add.",
    ],
    watch:
      "The height of the triangle goes straight up from its base. A slanted side is not the height.",
    principle: prismPrinciple,
  },
  "prism-height-lateral": {
    goal: "Find the height of a prism from its lateral surface area and the sides of its base.",
    intuition:
      "The lateral surface is the faces around the prism, without the two bases. It unrolls into one rectangle. One side of the rectangle goes around the base. The other side is the height. So the area divided by the distance around gives the height.",
    method: [
      "Add the sides of the base to get its perimeter, the distance around it.",
      "Write the lateral area as the perimeter times the height.",
      "Divide the lateral area by the perimeter.",
    ],
    watch:
      "Use the distance around the base, not its area. The lateral surface leaves the two bases out.",
    principle: prismPrinciple,
  },
  "open-box-area": {
    goal: "Find the area of the outside faces of a box that has no top.",
    intuition:
      "A closed box has 6 faces. Take the top away and 5 faces are left: the base and the four sides. Add only the faces that are there.",
    method: [
      "List the faces that are there: one base and four sides.",
      "Find the area of the base. Find the area of the four sides.",
      "Add. Count the base once.",
    ],
    watch: "Do not double the base. The matching face on top is missing.",
    principle:
      "Surface area adds the area of every face that is there. For an open box with base perimeter $P$, base area $B$ and height $h$, it is $Ph + B$.",
  },
  "joined-prisms-side": {
    goal: "Use the surface area lost when two equal prisms are joined to find the side of their square base.",
    intuition:
      "Stack two equal boxes. The two faces that touch can no longer be seen. So the new box has less surface area than the two boxes apart. The part that is lost is exactly those two faces.",
    method: [
      "Subtract the joined surface area from the surface area of the two prisms apart. The difference is the area of two bases.",
      "Write the surface area of one prism with the side $s$ of its base: two squares and four sides.",
      "Set the two expressions for the surface area equal, and solve for $s$.",
    ],
    watch:
      "Two faces are hidden, one from each prism. Subtract both of them, not one.",
    principle:
      "Joining two solids along equal faces hides both faces. If each solid has surface area $K$ and the joined faces each have area $F$, the new solid has surface area $2K - 2F$.",
  },
  "prism-area-expression": {
    goal: "Write the surface area of a prism whose base area contains a letter.",
    intuition:
      "The area of a rectangle is length times width. If the area is $12k$ and the length is 4, the width is $3k$, because $4 \\times 3k = 12k$. Now every edge is known, and the faces can be added.",
    method: [
      "Divide the area of the base by its length to get the width.",
      "Find the area of each pair of matching faces: base and top, front and back, left and right.",
      "Add the three pairs and combine the terms that have the letter.",
    ],
    watch: "Every face has a matching face across from it. Count both.",
    principle:
      "A rectangular prism with length $l$, width $w$ and height $h$ has surface area $S = 2lw + 2lh + 2wh$. An edge may be a number or an expression.",
  },
  "rectangle-pyramid-net": {
    goal: "Find the total surface area of a pyramid with a rectangular base from its net.",
    intuition:
      "A net is a solid cut open and laid flat. This one has a rectangle in the middle and four triangles around it. The base is not a square, so the triangles come in two different pairs.",
    method: [
      "Find the area of the rectangle.",
      "Find the area of one triangle on a long side: half of the side times the height of that triangle. Double it for the pair.",
      "Do the same for the pair on the short sides, with their own height.",
      "Add the rectangle and both pairs.",
    ],
    watch:
      "Match each triangle's height with the side it stands on. The two pairs have different heights.",
    principle:
      "The surface area of a solid is the area of its net. A pyramid on an $l$ by $w$ rectangle has surface area $lw + la + wb$. Here $a$ is the height of the triangles on the sides of length $l$, and $b$ is the height of those on the sides of length $w$.",
  },
  "table-solves-inequality": {
    goal: "Choose the table whose every pair of values makes an inequality true.",
    intuition:
      "An inequality in $x$ and $y$ says that one side is less or more than the other. A pair of numbers is a solution when it makes that sentence true. Take $y > 2x + 1$ and the pair $x = 3$, $y = 9$. The right side is $2(3) + 1 = 7$, and 9 is more than 7. So the pair is a solution.",
    method: [
      "Take a row. Put its $x$ into the right side and work it out.",
      "Compare the result with the $y$ in the same row. Is the inequality true?",
      "Test every row. One row that fails rules out the table.",
    ],
    watch:
      "Test all three rows. A table with two good rows and one bad row is still wrong. With $<$ or $>$, a row that gives equal sides fails.",
    principle: inequalityPrinciple,
  },
  "table-solves-system": {
    goal: "Choose the table whose every pair of values makes two inequalities true.",
    intuition:
      "Two inequalities taken together are called a system. A pair of numbers is a solution of the system when it makes both of them true. If it fails one, it is not a solution.",
    method: [
      "Take a row. Put its $x$ into the first inequality and compare with its $y$.",
      "Do the same with the second inequality.",
      "Keep the table only if every row passes both tests.",
    ],
    watch: "A row must pass both tests. Passing one is not enough.",
    principle: inequalityPrinciple,
  },
  "point-solves-system": {
    goal: "Choose the point that makes two inequalities true.",
    intuition:
      "A point $(x, y)$ is a pair of numbers: first $x$, then $y$. It is a solution of two inequalities taken together when it makes both of them true. Numbers can test this without a graph.",
    method: [
      "Put the $x$ of a point into the first inequality. Compare the result with its $y$.",
      "If that is true, put the same $x$ into the second inequality and compare again.",
      "The answer is the point that passes both tests.",
    ],
    watch: "Do not stop after the first inequality. Some points pass only one.",
    principle: inequalityPrinciple,
  },
  "system-of-a-point": {
    goal: "Choose the pair of inequalities that a given point makes true.",
    intuition:
      "In the point $(5, -2)$ the first number is $x$ and the second is $y$. So $x = 5$ and $y = -2$. Compare each number with the one in its own inequality.",
    method: [
      "Read $x$ and $y$ from the point, in that order.",
      "Compare $x$ with the number in the inequality for $x$. Compare $y$ with the number in the inequality for $y$.",
      "Choose the pair of inequalities where both are true.",
    ],
    watch: "Below zero, the number farther from zero is less: $-8 < -3$.",
    principle: inequalityPrinciple,
  },
  "kind-from-table": {
    goal: "Tell from a table whether a function increases or decreases, and whether it is linear or exponential.",
    intuition:
      "Look at 3, 6, 12, 24. The values go up, so the function is increasing. The changes are 3, 6 and 12, which are not equal. But each value is 2 times the one before. A function that keeps multiplying by the same number is called exponential. One that keeps adding the same number is called linear.",
    method: [
      "Read the values in order as $x$ goes up. If they go up, the function is increasing. If they go down, it is decreasing.",
      "Subtract each value from the next. If the changes are equal, the function is linear.",
      "If not, divide each value by the one before. If the results are equal, the function is exponential.",
    ],
    watch:
      "These are two separate questions. A decreasing function can be linear or exponential.",
    principle: growthPrinciple,
  },
  "kind-from-graph": {
    goal: "Tell from a graph whether a function increases or decreases, and whether it is linear or exponential.",
    intuition:
      "Follow a graph from left to right. If it goes up, the function is increasing. If it goes down, the function is decreasing. A straight line means a steady change, which is called linear. A curve that is nearly flat at one end and steep at the other is the shape of repeated multiplying, which is called exponential.",
    method: [
      "Follow the graph from left to right. See whether it rises or falls.",
      "See whether it is straight or bends.",
      "Put the two answers together.",
    ],
    watch:
      "Read from left to right. A curve that is steep on the left and flat on the right is falling.",
    principle: growthPrinciple,
  },
  "kind-from-story": {
    goal: "Tell from a story whether a function increases or decreases, and whether it is linear or exponential.",
    intuition:
      "A tank that loses 5 liters every hour changes by the same amount each time. That is called linear. A tank that loses 5% of its water every hour loses less and less, because the water left is less. That is called exponential.",
    method: [
      "Find the word that says whether the amount goes up or down.",
      "See how the change is given. The same amount each time means linear.",
      "The same percent each time means exponential.",
    ],
    watch:
      "A percent of the current value is not a fixed amount. It changes as the value changes.",
    principle: growthPrinciple,
  },
  "kind-from-percent": {
    goal: "Decide what a rule with a percent makes: a linear or an exponential function, increasing or decreasing.",
    intuition:
      "A percent can be used in two ways. 30% of the input $x$ is $0.3x$, a number times $x$. That is a straight-line rule, which is called linear. Taking 30% of the value before, again and again, is repeated multiplying. That is called exponential.",
    method: [
      "Ask what the percent is taken of: the input $x$, or the value before.",
      "If it is taken of $x$, write the rule with a decimal times $x$. It is linear. See whether a larger $x$ gives a larger value.",
      "If it is taken of the value before, the rule multiplies by the same number each time. It is exponential. A number more than 1 makes it increase, and one less than 1 makes it decrease.",
    ],
    watch:
      "A percent does not always mean exponential. Look at what it is a percent of.",
    principle: growthPrinciple,
  },
  "statement-of-graph": {
    goal: "Choose the statement that tells whether a graph is linear or nonlinear, and increasing or decreasing.",
    intuition:
      "A graph that is one straight line is called linear. A graph that bends is called nonlinear. Going from left to right, a graph that rises is increasing and one that falls is decreasing.",
    method: [
      "See whether the whole graph lies on one straight line.",
      "Follow it from left to right. See whether it rises or falls.",
      "Choose the statement where both parts are right.",
    ],
    watch: "Both parts of the statement must be right.",
    principle:
      "A function is linear when its graph is a straight line, and nonlinear when it is not. It is increasing when a larger $x$ always gives a larger $y$, and decreasing when a larger $x$ always gives a smaller $y$.",
  },
  "translation-rule": {
    goal: "Choose the coordinate rule of a slide.",
    intuition:
      "A slide moves every point the same way. It is called a translation. Moving 4 right adds 4 to the first coordinate, $x$. Moving 2 down subtracts 2 from the second coordinate, $y$. The rule is written $(x, y) \\to (x + 4, y - 2)$. The arrow means “goes to”.",
    method: [
      "Follow one corner from the first figure to its image.",
      "Count how far it goes right or left. That changes $x$: right adds, left subtracts.",
      "Count how far it goes up or down. That changes $y$: up adds, down subtracts.",
      "Write the rule and test it on the corner.",
    ],
    watch: "Go from the first figure to the image, not back.",
    principle:
      "A translation by $a$ units horizontally and $b$ units vertically has the rule $(x, y) \\to (x + a, y + b)$. A negative $a$ moves left, and a negative $b$ moves down.",
  },
  "rotation-rule": {
    goal: "Choose the coordinate rule of a turn about the origin.",
    intuition:
      "Turn the point $(5, 2)$ a quarter turn counterclockwise, against the hands of a clock, about the origin. It was 5 across and 2 up. Now it is 5 up and 2 to the left: $(-2, 5)$. The two numbers traded places, and one changed sign. So the rule is $(x, y) \\to (-y, x)$.",
    method: [
      "Take one corner. Find which quarter of the plane it lands in after the turn.",
      "For $90^\\circ$ or $270^\\circ$ the two coordinates trade places. For $180^\\circ$ they stay in order.",
      "Use the quarter it lands in to find the sign of each coordinate.",
    ],
    watch:
      "Check the direction. $90^\\circ$ clockwise is the same turn as $270^\\circ$ counterclockwise.",
    principle:
      "About the origin and counterclockwise, a turn of $90^\\circ$ has the rule $(x, y) \\to (-y, x)$. A turn of $180^\\circ$ has $(x, y) \\to (-x, -y)$. A turn of $270^\\circ$ has $(x, y) \\to (y, -x)$.",
  },
  "dilation-rule-drawn": {
    goal: "Choose the coordinate rule of an enlargement or a reduction drawn on a grid.",
    intuition:
      "A dilation makes a figure larger or smaller and keeps its shape. With the origin as its center, it multiplies both coordinates of every point by one number, called the scale factor. If $(2, 3)$ goes to $(6, 9)$, both numbers were multiplied by 3.",
    method: [
      "Choose a corner and read its coordinates before and after.",
      "Divide each new coordinate by the old one. Both give the same number, the scale factor.",
      "Write the rule with that number in front of $x$ and in front of $y$.",
    ],
    watch: "Divide new by old. Old by new gives the way back.",
    principle: dilationPrinciple,
  },
  "dilation-rule-told": {
    goal: "Choose the coordinate rule of a dilation from its scale factor or from two matching sides.",
    intuition:
      "A dilation makes a figure larger or smaller and keeps its shape. The scale factor is the number that every length is multiplied by. With the origin as the center, it multiplies both coordinates of every point too.",
    method: [
      "Find the scale factor. From two matching sides, divide the new length by the old length.",
      "Multiply both $x$ and $y$ by it.",
      "Check the size: a factor more than 1 enlarges, and one between 0 and 1 reduces.",
    ],
    watch: "Multiply, do not add. Adding a number slides the figure.",
    principle: dilationPrinciple,
  },
  "two-letter-like-terms": {
    goal: "Combine the like terms of an expression with two letters.",
    intuition:
      "A term is a number times letters, such as $5x^2y$. Three boxes of pens and two boxes of pens make five boxes of pens. Boxes of pens and boxes of paper do not add that way. In the same way, terms combine only when their letters and powers are the same. They are then called like terms.",
    method: [
      "Mark the terms that have the same letters with the same powers.",
      "Add the numbers in front of them. Keep the sign that stands before each term.",
      "Leave terms that are not alike apart.",
    ],
    watch:
      "$x^2y$ and $xy^2$ are not alike. The powers are on different letters.",
    principle: likePrinciple,
  },
  "two-letter-multipliers": {
    goal: "Multiply two sums by decimals and combine the like terms.",
    intuition:
      "In $0.5(6x - 4y)$ the 0.5 multiplies both terms inside. Half of $6x$ is $3x$, and half of $-4y$ is $-2y$. After both products are written out, add the $x$ terms and add the $y$ terms.",
    method: [
      "Multiply each term in the first parentheses by the number in front.",
      "Do the same for the second. Take the sign in front of the number with you.",
      "Add the terms with the same letter.",
    ],
    watch: "The number in front multiplies both terms, not only the first.",
    principle:
      "For any numbers $k$, $a$ and $b$, $k(a + b) = ka + kb$. This is called the distributive property. Terms with the same letters and powers are then added by adding their coefficients, the numbers in front.",
  },
  "two-letter-difference": {
    goal: "Subtract one expression with two letters from another.",
    intuition:
      "Taking away $3x - 2y$ takes away $3x$ and gives back $2y$. So subtracting changes the sign of every term in the second parentheses. Then terms with the same letters are added.",
    method: [
      "Write the second expression with every sign changed.",
      "Put terms with the same letters and powers together.",
      "Add the numbers in front of them.",
    ],
    watch: "Change every sign in the second parentheses, not only the first.",
    principle: `${likePrinciple} Subtracting an expression is adding its opposite: $A - B = A + (-B)$.`,
  },
  "two-letter-product": {
    goal: "Multiply two sums that have two letters.",
    intuition:
      "Each term of the first sum multiplies each term of the second. With two terms in each, that makes four products. Two of the products have both letters, so they are alike and can be added.",
    method: [
      "Multiply the first term by both terms of the second sum.",
      "Multiply the second term by both terms of the second sum.",
      "Add the two products that have the same letters.",
    ],
    watch: "Do not stop at first times first and last times last.",
    principle:
      "For any numbers, $(a + b)(c + d) = ac + ad + bc + bd$. Powers of the same letter multiply by adding exponents: $x^2 \\cdot x^2 = x^4$.",
  },
  "equation-from-points": {
    goal: "Choose the equation of a trend from the points alone.",
    intuition:
      "A scatterplot shows pairs of numbers as points. When the points lie near a straight line, that line is a model of the data. In $y = 0.5x + 6$, the 6 is the height at $x = 0$, called the $y$-intercept. The 0.5 is the slope: $y$ goes up 0.5 for each 1 to the right. A minus sign there means going down.",
    method: [
      "Picture a line through the middle of the points.",
      "See whether it goes up or down from left to right. That gives the sign of the number multiplying $x$.",
      "Carry the line back to $x = 0$. The height there gives the number without $x$ and its sign.",
      "Choose the equation where both agree.",
    ],
    watch:
      "The number without $x$ may be written first. Look for the number that multiplies $x$, not for the first number.",
    principle: trendPrinciple,
  },
  "predict-from-points": {
    goal: "Predict a value from the trend in a scatterplot with no line drawn.",
    intuition:
      "The points in a scatterplot do not lie exactly on a line, but they follow one. A line through the middle of them shows what to expect. To predict, read that line, not the nearest point.",
    method: [
      "Picture or draw a straight line with about as many points above it as below it.",
      "Find the given value on the $x$-axis and go straight up to the line. Carry the line on when the value is past the last point.",
      "Go across to the $y$-axis and read the height.",
    ],
    watch: "One point can be unusually high or low. Use the line.",
    principle: trendPrinciple,
  },
  "dot-plot-one-statement": {
    goal: "Test statements about a dot plot and choose the one asked for.",
    intuition:
      "In a dot plot each dot is one answer, stacked above its value. So counting dots answers most questions. If 5 of 20 dots are at 3, then 5 of the 20 gave the answer 3, which is one fourth of them.",
    method: [
      "Read whether you need the statement that is supported or the one that is not.",
      "For each statement, find the values it talks about and count their dots.",
      "Compare the count with what the statement says. For a part of the data, divide by the number of all the dots.",
    ],
    watch:
      "“At least 4” includes 4. “4 or fewer” includes 4 too. “More than 4” does not.",
    principle: countPrinciple,
  },
  "dot-plot-prediction": {
    goal: "Choose the prediction that a sample in a dot plot supports.",
    intuition:
      "A random sample is a small group chosen by chance from a larger one. Its parts are close to the parts of the larger group. If 4 of 20 orders had 3 toppings, that is one fifth. About one fifth of the next 100 orders, or 20, should have 3 toppings.",
    method: [
      "Count the dots for the values that a prediction talks about. Add when it names two values.",
      "Compare the counts, or find what part of the sample they are.",
      "Take the same part of the larger number and compare it with the prediction.",
    ],
    watch:
      "Do not carry the count over unchanged. Carry over the part of the whole.",
    principle:
      "If $k$ of $n$ members of a random sample have a property, about $\\frac{k}{n}$ of the larger group is expected to have it. Among $N$ more, that is about $\\frac{k}{n} \\times N$.",
  },
  "histogram-statement": {
    goal: "Test statements that add up the bars of a histogram.",
    intuition:
      "A histogram groups numbers into equal intervals. The height of a bar tells how many numbers fall in its interval. A statement about a longer stretch covers several bars, so their heights are added.",
    method: [
      "Find the bars that a statement covers. Each bar starts at the number on its left.",
      "Read their heights and add them.",
      "Compare with the other bars, with half of the total, or with the number in the statement.",
    ],
    watch:
      "Compare the sums, not the tallest bars. One tall bar can be less than two short ones together.",
    principle: countPrinciple,
  },
  "box-plots-statement": {
    goal: "Test statements about two box plots.",
    intuition:
      "A box plot shows five numbers in order: the least, the left edge of the box, the line inside, the right edge and the greatest. They cut the data into four parts with about a fourth of the data in each. The line inside is the median, the middle of the data. The length of the box is called the interquartile range.",
    method: [
      "Read the five numbers of each plot.",
      "For shape, compare the two sides. The plot is symmetric when the parts on the left match the parts on the right.",
      "For the middle, compare the medians. For spread, compare the lengths of the boxes or the distances from end to end.",
      "Test each statement with these numbers.",
    ],
    watch:
      "A longer part does not hold more data. Each of the four parts holds about a fourth.",
    principle:
      "For a box plot with numbers $a \\le b \\le c \\le d \\le e$, the median is $c$, the range is $e - a$ and the interquartile range is $d - b$. The plot is symmetric when $c - b = d - c$ and $b - a = e - d$.",
    senses: { range: "range-statistics" },
  },
  "two-dot-plots-statement": {
    goal: "Test statements about the shape, middle and spread of two dot plots.",
    intuition:
      "Fold a dot plot at its middle. If the stacks on the left land on equal stacks on the right, the plot is symmetric. The range tells how spread out the data are: the greatest value minus the least. The median is the middle dot when the dots are counted in order.",
    method: [
      "For shape, compare the stacks at equal distances from the middle.",
      "For the range, subtract the first value with a dot from the last one.",
      "For the median, count the dots in order from the left until the middle one.",
      "Test each statement with these results.",
    ],
    watch: "A taller stack means more of the same value, not a larger value.",
    principle:
      "Data are symmetric about $c$ when, for every distance $d$, the value $c - d$ occurs as often as $c + d$. The range is the greatest value minus the least. The median of an odd number of values is the middle one in order.",
    senses: { range: "range-statistics" },
  },
  "line-parabola-pair": {
    goal: "Choose the point where a line meets a parabola, from their two rules.",
    intuition:
      "A point where two graphs meet is on both of them. So both rules give the same $y$ for its $x$. Setting the two rules equal leaves one equation with only $x$ in it. Each solution gives one meeting point, written as a pair $(x, y)$.",
    method: [
      "Set the two rules equal to each other.",
      "Move every term to one side so that the other side is 0. Solve for $x$.",
      "Put each $x$ into the rule of the line to get its $y$.",
      "Choose the pair with both numbers right.",
    ],
    watch:
      "Test a choice in both rules. A point on only one of the graphs is not a meeting point.",
    principle: meetPrinciple,
  },
  "vertical-line-parabola": {
    goal: "Find the point where a vertical line meets a parabola.",
    intuition:
      "Every point on the line $x = 3$ has 3 as its first number. So the meeting point has $x = 3$, and only $y$ is left to find. The rule of the parabola gives it.",
    method: [
      "Read $x$ from the equation of the vertical line.",
      "Put that number in place of $x$ in the other rule.",
      "Work inside the parentheses first, then square, then multiply, then add or subtract.",
      "Write the pair with $x$ first.",
    ],
    watch: "Squaring means multiplying a number by itself, not by 2.",
    principle: meetPrinciple,
  },
  "shared-square-pair": {
    goal: "Solve a system of two equations that hold the same expression.",
    intuition:
      "Suppose $x + 2 = 5$ and $y = (x + 2)^2$. The part $x + 2$ is in both, and the first equation says that it is 5. So the second says $y = 5^2 = 25$. There is no need to multiply out the square.",
    method: [
      "Find the part that both equations share.",
      "Put its value into the second equation and work out $y$.",
      "Solve the first equation for $x$.",
      "Write the pair with $x$ first.",
    ],
    watch: "The first equation gives the value of the whole part, not of $x$.",
    principle:
      "When an expression equals a number, the number may take its place anywhere. This is called substitution.",
  },
  "shifted-circle-points": {
    goal: "Choose the two points where a line meets a circle.",
    intuition:
      "The equation $(x - 5)^2 + y^2 = 25$ is a circle. Its center is $(5, 0)$, and every point on it is 5 away from the center. A point is a solution of the system when it is on this circle and on the line. Numbers can test both.",
    method: [
      "Put both points of a choice into the equation of the line. Rule out a choice when one of them fails.",
      "Put the points that are left into the equation of the circle.",
      "Choose the pair of points that pass both tests.",
    ],
    watch:
      "In $(x - 5)^2$ the center is at $x = 5$, not at $-5$. Subtract before you square.",
    principle:
      "The circle with center $(h, k)$ and radius $r$ has the equation $(x - h)^2 + (y - k)^2 = r^2$. A line meets it in two points, one point or none.",
  },
  "mixed-number-scale": {
    goal: "Find an actual length when the scale and the drawing use mixed numbers.",
    intuition:
      "Say half an inch stands for 3 miles. In a length of 2 inches, half an inch fits 4 times. Each time stands for 3 miles, so the length is 12 miles. Mixed numbers work the same way: first divide, then multiply.",
    method: [
      "Write each mixed number as a fraction.",
      "Divide the measured length by the scale length. This tells how many times it fits.",
      "Multiply by the actual length that one scale length stands for.",
    ],
    watch:
      "The scale may not be for 1 inch. Divide by the scale length before you multiply.",
    principle:
      "On a scale drawing, drawn and actual lengths are proportional. If $a$ on the drawing stands for $b$, then a drawn length $m$ stands for $\\frac{m}{a} \\times b$.",
  },
  "scale-model-area": {
    goal: "Find the area of a scale model from the actual area and the scale of the lengths.",
    intuition:
      "Make every length half as long. A 4 by 6 rectangle becomes 2 by 3. Its area goes from 24 to 6, which is one fourth, not one half. The factor acts once on the length and once on the width.",
    method: [
      "Multiply the length factor by itself. This is the factor for the area.",
      "Multiply the actual area by it.",
    ],
    watch: "Do not multiply the area by the length factor only once.",
    principle: areaPrinciple,
  },
  "possible-scale-factor": {
    goal: "Choose a number that could be the scale factor of an enlargement or a reduction.",
    intuition:
      "A scale factor is the number that every side is multiplied by. Multiplying by more than 1 makes a side longer. Multiplying by a number between 0 and 1 makes it shorter.",
    method: [
      "Decide whether the new figure is larger or smaller.",
      "Compare each fraction with 1. The top is greater than the bottom when the fraction is more than 1.",
      "Choose the one on the right side of 1.",
    ],
    watch: "A factor equal to 1 changes nothing.",
    principle:
      "A similar figure with scale factor $k > 0$ has every side multiplied by $k$. It is an enlargement when $k > 1$ and a reduction when $k < 1$.",
  },
  "root-scale-area": {
    goal: "Find a new area when every side is multiplied by a square root.",
    intuition:
      "The square root of 3, written $\\sqrt{3}$, is the number that gives 3 when multiplied by itself. If every side is multiplied by $\\sqrt{3}$, the area is multiplied by it twice. So the area becomes 3 times as large.",
    method: [
      "Multiply the side factor by itself.",
      "Square a number in front of the root too.",
      "Multiply the old area by the result.",
    ],
    watch: "Square the factor. Do not double it.",
    principle: areaPrinciple,
  },
  "split-by-area": {
    goal: "Split a total between two squares when the amount goes with the area.",
    intuition:
      "A square with sides 3 times as long holds 9 small squares. So it needs 9 times as much seed. Together the two squares need 10 equal parts: 9 for the larger and 1 for the smaller.",
    method: [
      "Square the ratio of the sides to get the ratio of the areas.",
      "Add the two parts. Divide the total by that number to find one part.",
      "Multiply by the number of parts in the square that is asked about.",
    ],
    watch: "Split by the areas, not by the sides.",
    principle: areaPrinciple,
  },
  "lettered-radii-area": {
    goal: "Compare the areas of two circles whose radii are multiples of the same letter.",
    intuition:
      "The area of a circle is $\\pi$ times the radius times the radius. With radii $2n$ and $6n$, the second radius is 3 times the first, whatever $n$ is. The area uses the radius twice, so it is 9 times as large.",
    method: [
      "Read which circle is compared with which.",
      "Divide the two radii. The letter cancels.",
      "Square the result.",
    ],
    watch: "“How many times the area of” names the circle to divide by.",
    principle: areaPrinciple,
  },
  "equation-by-count": {
    goal: "Choose the quadratic equation that has a stated number of real solutions.",
    intuition:
      "In $2x^2 + 3x - 5 = 0$ the numbers are $a = 2$, $b = 3$ and $c = -5$. Work out $b^2 - 4ac$, which here is $9 + 40 = 49$. This number is called the discriminant. It stands under a square root in the formula for the solutions. A positive number has two square roots, 0 has one, and a negative number has no real one.",
    method: [
      "Read $a$, $b$ and $c$ from each equation, with their signs.",
      "Work out $b^2 - 4ac$.",
      "Less than 0 means no real solutions. Equal to 0 means one. More than 0 means two.",
    ],
    watch:
      "Keep the signs. When $a$ and $c$ have different signs, $-4ac$ is positive.",
    principle: discriminantPrinciple,
  },
  "square-equation-by-count": {
    goal: "Choose the equation with a squared part that has a stated number of real solutions.",
    intuition:
      "In $(x - 4)^2 = 9$ the square equals 9. Both 3 and $-3$ have the square 9, so there are two solutions. In $(x - 4)^2 = 0$ only 0 works, so there is one. In $(x - 4)^2 = -9$ nothing works, because no real number has a negative square.",
    method: [
      "Move any number outside the square to the other side.",
      "Divide by the number in front of the square.",
      "Look at the other side: positive gives two solutions, 0 gives one, and negative gives none.",
    ],
    watch:
      "First get the square alone. $(x - 4)^2 + 5 = 5$ means that the square is 0.",
    principle:
      "For real numbers $h$ and $d$, the equation $(x - h)^2 = d$ has two real solutions when $d > 0$, one when $d = 0$ and none when $d < 0$.",
  },
  "discriminant-value": {
    goal: "Tell from the value of $b^2 - 4ac$ what kind of solutions a quadratic equation has.",
    intuition:
      "The formula for the solutions of $ax^2 + bx + c = 0$ has the square root of $b^2 - 4ac$ in it. This number is called the discriminant. If it is 25, the root is 5, and the solutions are fractions or whole numbers. If it is 26, the root never ends or repeats as a decimal. Such numbers are called irrational.",
    method: [
      "Look at the sign first. Negative means no real solutions, and 0 means one.",
      "If it is positive, ask whether it is a perfect square, such as 1, 4, 9 or 16.",
      "A perfect square gives two rational solutions, which can be written as fractions. Any other positive integer gives two irrational ones.",
    ],
    watch:
      "This test for rational solutions needs integers for $a$, $b$ and $c$.",
    principle: discriminantPrinciple,
  },
  "integer-limit-no-solution": {
    goal: "Find the greatest or least integer coefficient that leaves a quadratic equation with no real solutions.",
    intuition:
      "An equation $ax^2 + bx + c = 0$ has no real solutions when $b^2 - 4ac$ is less than 0. With one coefficient unknown, this gives an inequality for it. Its integer solutions stop at one end. The question asks for the one at that end.",
    method: [
      "Write $b^2 - 4ac < 0$ with the numbers you know.",
      "Solve the inequality for the unknown. Turn the sign around if you divide by a negative number.",
      "Find the integer nearest the limit that still fits.",
    ],
    watch:
      "At the limit itself the equation has one solution. So the limit does not count.",
    principle: discriminantPrinciple,
  },
  "coefficient-sum-possible": {
    goal: "Find a possible sum of the coefficients of a quadratic from its zeros or its vertex.",
    intuition:
      "Coefficients are the numbers in $ax^2 + bx + c$. When $a$ is not known, many quadratics fit the facts. But their sums still follow a rule. For example, putting $x = 1$ into the rule gives $a + b + c$, so that sum is a height on the graph.",
    method: [
      "Write the rule with $a$ in it, from the zeros or from the vertex.",
      "Express the sum in terms of $a$, or see it as the height at $x = 1$.",
      "Use what is said about $a$ to see which values are possible.",
    ],
    watch:
      "More than one sum can be possible. Test which choice fits, not which $a$ is right.",
    principle:
      "For $f(x) = ax^2 + bx + c$, $f(1) = a + b + c$. If the zeros are $p$ and $q$, then $f(x) = a(x - p)(x - q)$, so $b = -a(p + q)$ and $c = apq$.",
  },
  "coefficients-from-graph": {
    goal: "Use two points on a parabola to find its missing coefficients.",
    intuition:
      "A point on a graph makes the equation of the graph true. So each point gives one equation. Two unknown numbers, $b$ and $c$, need two equations.",
    method: [
      "Put the $x$ and $y$ of the first point into the rule. Do the same with the second point.",
      "Subtract one equation from the other. The $c$ drops out, and $b$ is left to find.",
      "Put $b$ back into one equation to find $c$. Then answer the question.",
    ],
    watch: "Square a negative $x$ with its sign: $(-3)^2 = 9$.",
    principle: quadraticDataPrinciple,
  },
  "vertex-to-standard": {
    goal: "Write a quadratic in standard form from its vertex and one more point.",
    intuition:
      "The vertex is the turning point of a parabola. If it is at $(3, -4)$, the rule is $a(x - 3)^2 - 4$, because the square is 0 at $x = 3$. The other point tells how steep the parabola is, which gives $a$. Multiplying out gives the standard form, $ax^2 + bx + c$.",
    method: [
      "Write $a(x - h)^2 + k$ with the vertex $(h, k)$.",
      "Put the other point in and solve for $a$.",
      "Multiply out the square. Multiply each term by $a$. Then add $k$.",
    ],
    watch: "The number $a$ multiplies all three terms of the square.",
    principle:
      "A parabola with vertex $(h, k)$ has the rule $f(x) = a(x - h)^2 + k$ with $a \\ne 0$. In standard form this is $ax^2 - 2ahx + ah^2 + k$.",
  },
  "table-equal-outputs": {
    goal: "Choose the rule of a quadratic from a table in which two inputs give the same output.",
    intuition:
      "Suppose $f(1) = 7$ and $f(5) = 7$. The product $(x - 1)(x - 5)$ is 0 at both inputs. So $a(x - 1)(x - 5) + 7$ gives 7 at both, whatever $a$ is. A third pair then settles $a$.",
    method: [
      "Find the two inputs with the same output, $k$.",
      "Write $a(x - p)(x - q) + k$ with those inputs $p$ and $q$.",
      "Put the third pair in to find $a$.",
    ],
    watch:
      "In $(x - p)$ the sign is minus. An input of $-2$ gives the factor $(x + 2)$.",
    principle: quadraticDataPrinciple,
  },
  "two-summaries-list": {
    goal: "Choose the statement that gives two summaries of a list correctly.",
    intuition:
      "Four numbers are often used to sum up a list. The mean is the sum shared equally. The median is the middle value in order. The mode is the value that occurs most often. The range is the greatest value minus the least. A statement with two of them is true only if both are right.",
    method: [
      "Write the list in order from least to greatest.",
      "Find each summary that the statements talk about.",
      "Choose the statement in which both numbers are right.",
    ],
    watch:
      "Find the median from the list in order, not from the list as it is given.",
    principle: summaryPrinciple,
    senses: { mean: "mean-average", range: "range-statistics" },
  },
  "two-summaries-stem-leaf": {
    goal: "Choose the statement that gives two summaries of a stem-and-leaf plot correctly.",
    intuition:
      "In a stem-and-leaf plot each leaf is one value. The stem gives its tens and the leaf its ones. The values are already in order. So the first and last leaves give the range, the middle leaf gives the median, and the leaf repeated most in one row gives the mode.",
    method: [
      "Read the key to see how a stem and a leaf make a number.",
      "Count the leaves from the start to find the middle one, the median.",
      "Look for the most repeated leaf in a row, the mode. Subtract the least value from the greatest for the range.",
    ],
    watch: "Always join the leaf to its stem. A leaf alone is not a value.",
    principle: summaryPrinciple,
    senses: { range: "range-statistics" },
  },
  "extremes-stem-leaf": {
    goal: "Choose the statement that gives the least and the greatest value of a stem-and-leaf plot.",
    intuition:
      "Each leaf in the plot is one value. The stem in front gives its tens. The rows go up in order, and so do the leaves in a row. So the least value is at the very start and the greatest is at the very end.",
    method: [
      "Read the key.",
      "Join the first leaf of the first row to its stem. This is the least value.",
      "Join the last leaf of the last row to its stem. This is the greatest value.",
    ],
    watch:
      "The largest leaf in the plot may not belong to the greatest value. Look at the stem first.",
    principle:
      "In a stem-and-leaf plot with ordered rows, the first leaf of the first row is the least value. The last leaf of the last row is the greatest value.",
  },
  "spread-of-dots": {
    goal: "Compare the medians and the spread of two dot plots.",
    intuition:
      "Slide all the dots of a plot 3 to the right. Every value goes up by 3, and so does the middle one, the median. But the dots are just as far apart as before, so the spread is the same. Now pull the outer dots away from the middle. The median stays, and the spread grows.",
    method: [
      "Find the median of each plot: the middle dot in order.",
      "Compare the spread. For the range, subtract the first value from the last. For the standard deviation, compare how far the dots lie from their mean.",
      "Choose the statement in which both parts are right.",
    ],
    watch: "Dots farther to the right are larger, not more spread out.",
    principle: spreadPrinciple,
    senses: { range: "range-statistics", mean: "mean-average" },
  },
  "most-spread-list": {
    goal: "Choose the data set with the greatest or least standard deviation without computing it.",
    intuition:
      "The standard deviation is about how far values lie from their mean. In 50, 51, 52 the values are close together, so it is small. In 1, 10, 19 they are far apart, so it is large. The size of the numbers does not matter.",
    method: [
      "For each set, see how far apart the values are.",
      "Compare the sets by their distances, not by their sizes.",
      "Choose the most or the least spread out, as the question asks.",
    ],
    watch: "Large numbers can have a small standard deviation.",
    principle: spreadPrinciple,
    senses: { mean: "mean-average" },
  },
  "two-way-table-total": {
    goal: "Find the probability of one kind from the totals of a two-way table.",
    intuition:
      "A two-way table counts things in two ways at once. If 12 of 40 shirts are small, whatever they are made of, then a shirt chosen at random is small with probability $\\frac{12}{40}$. The 12 is a total: all the cells for small, added.",
    method: [
      "Find the row or column of the kind that is asked about. Read its total, or add its cells.",
      "Find the total of the whole table.",
      "Divide the first by the second. Simplify the fraction.",
    ],
    watch:
      "Use the total of the whole table below, not the total of one row or column.",
    principle:
      "When every member of a group is equally likely to be chosen, the probability of a kind is the number of that kind divided by the number in the whole group.",
  },
  "proportional-story": {
    goal: "Decide which situation is a proportional relationship.",
    intuition:
      "Rides cost 3 dollars each and there is no other cost. Then 2 rides cost 6 and 4 rides cost 12: twice as many rides cost twice as much. This is called a proportional relationship. With an entry fee, 0 rides already cost something, and doubling the rides does not double the cost.",
    method: [
      "Find the two amounts in the story.",
      "Ask what one amount is when the other is 0. If it is not 0, the relationship is not proportional.",
      "Check that each step adds the same amount.",
    ],
    watch:
      "Read whether the question asks for a proportional situation or for one that is not.",
    principle: proportionPrinciple,
  },
  "proportional-table": {
    goal: "Choose the table that shows a proportional relationship.",
    intuition:
      "In a proportional relationship, $y$ is always the same number times $x$. So dividing $y$ by $x$ gives the same number in every row. If 2 bags cost 10 and 5 bags cost 25, both rows give 5 for one bag.",
    method: [
      "Divide $y$ by $x$ in the first row of a table.",
      "Do the same in the other rows.",
      "Choose the table in which the result never changes.",
    ],
    watch: "Check every row. Two rows can agree and the third can fail.",
    principle: proportionPrinciple,
  },
  "proportional-equation": {
    goal: "Decide from an equation whether a relationship is proportional.",
    intuition:
      "In $y = 4x$, $y$ is 4 times $x$ and nothing else happens. For $x = 0$ it gives 0. That is proportional. In $y = 4x + 3$ a 3 is added every time. For $x = 0$ it gives 3, so the relationship is not proportional.",
    method: [
      "Put $x = 0$ into the equation and find $y$.",
      "See whether a number is added or subtracted at the end.",
      "It is proportional only when $y$ is a number times $x$ with nothing added.",
    ],
    watch:
      "A straight line is not enough. The line must also go through $(0, 0)$.",
    principle: proportionPrinciple,
  },
  "graph-of-proportional-rule": {
    goal: "Choose the graph of a proportional rule.",
    intuition:
      "The rule $y = 2x$ gives 0 for $x = 0$, so its line goes through the origin, the point $(0, 0)$. For $x = 1$ it gives 2, so the line goes up 2 for each 1 to the right. With a negative number in the rule the line goes down instead.",
    method: [
      "Find the points for $x = 0$ and for one more $x$.",
      "Choose the line that goes through both.",
      "Check the direction: a positive number rises from left to right, and a negative one falls.",
    ],
    watch: "A line that misses the origin is not proportional.",
    principle: proportionPrinciple,
  },
  "rule-of-table": {
    goal: "Choose the rule that turns each number of a table into the one beside it.",
    intuition:
      "In the pair 3 and 12 you could add 9 or multiply by 4. The next pair decides. If it is 5 and 20, adding 9 gives 14, which is wrong. Multiplying by 4 gives 20, which is right. The rule must fit every pair.",
    method: [
      "Look at one pair. Think of a way to go from the first number to the second.",
      "Try that rule on the other pairs.",
      "If it fails on one, try another rule.",
    ],
    watch: "A rule that fits only the first pair is not the rule.",
    principle: rulePrinciple,
  },
  "expression-next-in-table": {
    goal: "Choose the expression that carries the pattern of a table on to a new number.",
    intuition:
      "If 1 box has 8 crayons, 2 boxes have 16 and 3 boxes have 24, then each box adds 8. For 10 boxes there are ten 8s, which is $10 \\times 8$. There is no need to fill in every row between.",
    method: [
      "Find how much goes with 1.",
      "Check it on the other rows: multiply the first number by it.",
      "Multiply the new number by the same amount.",
    ],
    watch: "Adding once to the last row gives only the next row.",
    principle: rulePrinciple,
  },
  "any-line-equation": {
    goal: "Choose the equation of a drawn line that may rise or fall, with a whole or a fraction slope.",
    intuition:
      "A line needs two facts: where it crosses the $y$-axis and how steep it is. The steepness is called the slope. It is the change in $y$ divided by the change in $x$. If the line goes down 3 while it goes right 2, the slope is $-\\frac{3}{2}$.",
    method: [
      "Read the crossing on the $y$-axis. This is $b$ in $y = mx + b$.",
      "Go from one marked point to the other. Divide the change in $y$ by the change in $x$. This is $m$.",
      "A line that falls from left to right has a negative slope.",
    ],
    watch: "Put the change in $y$ on top. The change in $x$ goes below.",
    principle: linePrinciple,
  },
  "line-past-the-grid": {
    goal: "Find where a drawn line reaches a height that is past the grid.",
    intuition:
      "The grid shows only a part of a line, but its equation holds everywhere. So write the equation from the two points where the line crosses the axes. Then put the height in place of $y$ and solve for $x$.",
    method: [
      "Find the slope from the two crossings: the change in $y$ over the change in $x$.",
      "Write $y = mx + b$ with the crossing on the $y$-axis as $b$.",
      "Put the given height in for $y$ and solve for $x$.",
    ],
    watch: "Do not guess from the picture. The answer can be a fraction.",
    principle: linePrinciple,
  },
  "fraction-plus-term": {
    goal: "Add a fraction with letters and a term that is not a fraction.",
    intuition:
      "To add 5 to $\\frac{2}{3}$, write 5 as $\\frac{15}{3}$. Then the tops can be added. With letters it is the same: write the term over the denominator of the fraction, the part below the line.",
    method: [
      "Multiply the term by the denominator, and write it over that denominator.",
      "Add the tops.",
      "Take out a factor that all the terms on top share.",
    ],
    watch: "Multiply the term by the whole denominator, both of its parts.",
    principle: fractionPrinciple,
  },
  "factor-to-add": {
    goal: "Add two fractions with letters by factoring a denominator first.",
    intuition:
      "To add $\\frac{1}{6}$ and $\\frac{1}{2}$ you do not need 12 below. Because $6 = 3 \\times 2$, the number 6 works for both. In the same way, factor the longer denominator. If the other one is a factor of it, the longer one works for both.",
    method: [
      "Factor the longer denominator, the part below the line. Look for the other one in it. If the two are opposites, change a sign.",
      "Multiply the top and bottom of the other fraction by the missing factor.",
      "Add the tops over the common denominator. Simplify if you can.",
    ],
    watch:
      "$5 - x$ is the opposite of $x - 5$. Changing one into the other changes the sign of the fraction.",
    principle: fractionPrinciple,
  },
  "cancel-common-binomial": {
    goal: "Simplify a fraction whose top and bottom share a factor in parentheses.",
    intuition:
      "In $\\frac{3 \\times 7}{5 \\times 7}$ the 7 can be cancelled, because it multiplies the whole top and the whole bottom. An expression in parentheses can be cancelled in the same way, when it is a factor of both.",
    method: [
      "Take the shared parentheses out of the terms on top.",
      "Factor the number out of the bottom.",
      "Cancel the factor that is on both sides of the line.",
    ],
    watch: "Cancel only factors, never single terms of a sum.",
    principle: fractionPrinciple,
  },
  "cancel-from-cubics": {
    goal: "Simplify a fraction whose top and bottom have terms with $x^3$.",
    intuition:
      "The power $x^3$ means $x$ times $x$ times $x$. When every term on top has an $x$, it can be taken out. What is left may be one square minus another, such as $x^2 - 9$. That factors as $(x - 3)(x + 3)$.",
    method: [
      "Take the largest common factor out of the top, and out of the bottom.",
      "Factor a difference of two squares.",
      "Cancel the factors that the top and the bottom share. Use a minus sign to turn a difference around.",
    ],
    watch: "$9 - x^2$ is $-(x^2 - 9)$. Keep the minus sign.",
    principle: fractionPrinciple,
  },
  "roots-to-one-power": {
    goal: "Write a product of roots as one number times one power of $x$.",
    intuition:
      "The square root of $9x^3$ can be taken in two parts. The square root of 9 is 3. The square root of $x^3$ is $x$ to the power $\\frac{3}{2}$. The power inside goes on top and the kind of root goes below.",
    method: [
      "Split each root into the root of the number and the root of the power of $x$.",
      "Write each root of a power with a fraction exponent.",
      "Multiply the numbers. Add the exponents.",
    ],
    watch:
      "Take the root of the number too. Do not only change the exponent of $x$.",
    principle: rootPrinciple,
  },
  "exponent-from-roots": {
    goal: "Find an unknown exponent by writing roots as powers.",
    intuition:
      "The cube root of $x^2$ is $x$ to the power $\\frac{2}{3}$. If two powers of the same number are equal for every positive number, their exponents are equal. So an equation with roots turns into an equation with fractions.",
    method: [
      "Write each root as a power with a fraction exponent.",
      "For a power of a power, multiply the exponents.",
      "Make the bases the same, set the exponents equal, and solve.",
    ],
    watch: "The kind of root goes below the line in the exponent.",
    principle: rootPrinciple,
  },
  "product-of-roots-value": {
    goal: "Find the value of a product of two roots of the same kind.",
    intuition:
      "The square root of 2 times the square root of 8 is the square root of 16, which is 4. Neither root is a whole number, but the product is. Joining the powers under one root makes this easy to see.",
    method: [
      "Put both powers under one root.",
      "Add the exponents, because the base is the same.",
      "Divide the exponent by the kind of root. Work out the power.",
    ],
    watch: "A power is repeated multiplying: $2^5$ is 32, not 10.",
    principle: rootPrinciple,
  },
  "powers-to-one-base": {
    goal: "Write a product of powers of different numbers as one power.",
    intuition:
      "The numbers 9 and 27 look different, but both are powers of 3: $9 = 3^2$ and $27 = 3^3$. With the same base, the number that is raised to a power, their exponents can be added.",
    method: [
      "Write each number as a power of the same base.",
      "Multiply each new exponent by the exponent outside.",
      "Add the exponents.",
    ],
    watch: "Do not add the exponents while the bases are different.",
    principle: rootPrinciple,
  },
  "point-at-a-distance": {
    goal: "Find a point that is a given number of units from another point.",
    intuition:
      "A point is named by two numbers. The first, $x$, tells how far right or left it is. The second, $y$, tells how far up or down. Moving straight across changes only $x$. Moving straight up or down changes only $y$.",
    method: [
      "Read the coordinates of the given point.",
      "For a move right or left, add to or subtract from $x$. For a move up or down, add to or subtract from $y$.",
      "Keep the other number the same.",
    ],
    watch:
      "Below zero, moving left or down makes the number less: 5 units left of $-2$ is $-7$.",
    principle: gridPrinciple,
  },
  "right-triangle-corner": {
    goal: "Find a third point that makes a right triangle with two given points.",
    intuition:
      "The lines of a grid cross at square corners, which are called right angles. So a side that goes straight across and a side that goes straight up make a right angle where they meet. That corner lines up with both given points.",
    method: [
      "Read the two given points.",
      "Take $x$ from one point and $y$ from the other. This is a corner that lines up with both.",
      "Check that one side goes straight across and the other straight up or down.",
    ],
    watch: "There are two such corners. Only one of them is among the choices.",
    principle: gridPrinciple,
  },
  "side-from-three-corners": {
    goal: "Find a side of a rectangle when only three corners are plotted.",
    intuition:
      "The sides of this rectangle run along the lines of the grid. So the missing corner lines up with two of the corners you can see. It takes its $x$ from one of them and its $y$ from the other.",
    method: [
      "Find the missing corner from the two corners next to it.",
      "See which coordinate changes along the side.",
      "Count the units between the two values. Across zero, add the two distances from zero.",
    ],
    watch: "From $-3$ to 5 is 8 units, not 2.",
    principle: gridPrinciple,
  },
  "squares-apart-pair": {
    goal: "Choose the pair that fits a line and an equation that subtracts squares.",
    intuition:
      "The square of a number is the number times itself. The equation $x^2 - y^2 = 5$ is true for $x = 3$ and $y = 2$, because $9 - 4 = 5$. A solution of two equations must make both of them true. So each pair can be tested with numbers.",
    method: [
      "Test the pairs in the equation of the line, because it is easier.",
      "Square both numbers of each pair that is left, and subtract.",
      "Choose the pair that makes both equations true.",
    ],
    watch:
      "Changing the sign of a number does not change its square. Only the line can tell such pairs apart.",
    principle: meetPrinciple,
  },
  "means-and-spread": {
    goal: "Compare the means and the standard deviations of two short lists.",
    intuition:
      "The mean of a list is its sum shared equally. The standard deviation tells how far the values lie from their mean. The lists 70, 80, 90 and 75, 80, 85 both have the mean 80. But the first is more spread out, so its standard deviation is greater.",
    method: [
      "Add each list and divide by how many values it has. Compare the means.",
      "Find how far each value is from the mean of its own list.",
      "Compare the distances. Larger ones give a larger standard deviation. A calculator gives the exact numbers.",
    ],
    watch: "Measure each distance from the mean of its own list.",
    principle: spreadPrinciple,
    senses: { mean: "mean-average" },
  },
  "times-or-more": {
    goal: "Tell what an equation that multiplies and one that adds say about two amounts.",
    intuition:
      "In $y = 3x$ the 3 stands beside $x$, which means 3 times $x$. For $x = 5$, $y$ is 15. In $y = 3 + x$ the 3 is added. For $x = 5$, $y$ is 8, which is 3 more than 5. The two equations look alike but say different things.",
    method: [
      "Look at each equation. See whether the number multiplies the letter or is added to it.",
      "Say it in words: “times” for multiplying, “more than” for adding.",
      "Test both with one number.",
    ],
    watch: "$3x$ is 3 times $x$. It is not 3 more than $x$.",
    principle:
      "In $y = kx$ every $y$ is $k$ times its $x$. In $y = x + k$ every $y$ is $k$ more than its $x$. The first is called multiplicative and the second additive.",
  },
};
