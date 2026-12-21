/** Independent work for objectives where automatic grading measures only
 * preparation. The student and teacher editions share one prompt and rubric. */
export const labs = [
  {
    id: "1.1.B",
    title: "What happened between measurements?",
    prompt:
      "At hours $0,1,2,3,4$ a tank contains $2,4,3,5,4$ liters respectively. Draw two continuous graphs through all five readings. On one graph the amount never exceeds $5$. On the other it exceeds $5$ before hour $2$. Can the readings tell you the greatest amount in the tank?",
    key: "Connect successive readings by straight segments. The highest point is $(3,5)$. For a second graph insert $(1.5,6)$ between the readings at hours $1$ and $2$. Both match every measurement. Nothing in the data rules out an even higher peak between measurements.",
    check:
      "Mark all five measured points. Identify an unmeasured value where the two graphs disagree. Explain what can be concluded about the maximum.",
  },
  {
    id: "1.14.B",
    title: "Sharing a fixed cost",
    prompt:
      "A group pays a flat fee of 240 dollars and 15 dollars per person. Everyone shares the total equally. Express the cost per person as a function of group size. Sketch the model, state its practical domain and find the smallest group that pays at most 25 dollars each.",
    key: "For $n$ people the cost is $C(n)=(240+15n)/n=15+240/n$. Plot the positive integer inputs only. The values at $n=1,12,24$ are $255,35,25$. The fixed fee per person approaches zero, so $y=15$ is a horizontal asymptote. Since $n>0$, the budget requires $240≤10n$, or $n≥24$.",
    check:
      "Identify both charges, explain the domain and show why one fewer person exceeds the budget.",
  },
  {
    id: "2.6.A",
    title: "Three models of noisy data",
    prompt:
      "A culture has measured masses $1,2,4,8,17$ grams on days $-2,-1,0,1,2$ relative to a reference date. Use a spreadsheet to fit a line and a quadratic by least squares. Then fit a line to the natural logarithms of the masses and convert back to an exponential. Compare the sums of squared errors in grams squared.",
    key: "The linear fit is $6.4+3.8x$. The quadratic fit is approximately $3.82857+3.8x+1.28571x^2$. Exponentiating the fitted log intercept and slope gives $4.04879(2.02440)^x$. Subtract each fitted mass from the observed mass, square and add. The three sums are about $24.80$, $1.66$ and $0.21$. The exponential best fits these observations by this comparison. Long-term growth could slow.",
    check:
      "Report the three equations, show one residual in grams, compare on the original scale and explain why a short fit cannot establish a long-term growth law.",
  },
  {
    id: "2.7.C",
    title: "Two routes to one expression",
    prompt:
      "Write $h(x)=(3x-2)^4+5$ as a composition of two nonidentity functions in two ways. Use a different inner function each time. Verify the identities for every real input.",
    key: "First take $g(x)=3x-2$ and $f(u)=u^4+5$. Then $f(g(x))=(3x-2)^4+5$. Alternatively take $v(x)=(3x-2)^2$ and $w(u)=u^2+5$. Squaring the square gives the fourth power, so $w(v(x))=h(x)$ as well. All four formulas accept every real input.",
    check:
      "Identify inner and outer functions in both decompositions. Check by substitution, including the placement of the constant.",
  },
  {
    id: "2.10.A",
    title: "Reflect a growth curve",
    prompt:
      "Graph $y=2^x$ at the five integer inputs from $-2$ to $2$. Reflect the curve across $y=x$. Label the new points and identify the reflected function, its domain, range and asymptote.",
    key: "Swap each pair of coordinates. The points become $(1/4,-2),(1/2,-1),(1,0),(2,1),(4,2)$. They lie on $y=\\log_2 x$. Every positive input is allowed and every real output occurs. The horizontal asymptote $y=0$ becomes the vertical asymptote $x=0$.",
    check:
      "Place both curves on axes of equal scale. Explain the exchanged coordinates and the excluded boundary.",
  },
  {
    id: "2.13.B",
    title: "Invert a translated exponential",
    prompt:
      "Find the inverse of $f(x)=3^{x-2}+4$. State the domain and range of each function and verify both compositions with their restrictions.",
    key: "Subtract $4$ before taking logarithms. The inverse is $g(x)=2+\\log_3(x-4)$ for $x>4$. Then $f(g(x))=3^{\\log_3(x-4)}+4=x$. For every real $x$, $g(f(x))=2+\\log_3(3^{x-2})=x$. The range of $f$ consists of values greater than $4$ and the range of $g$ is all real numbers.",
    check:
      "Show both substitutions and explain why the input restriction belongs to the inverse.",
  },
  {
    id: "2.15.B",
    title: "Read a straight line on a logarithmic scale",
    prompt:
      "At hours $0,2,4,6$, observations are $5,20,80,320$. Plot the base-two logarithm of the observation against time. Fit the line, recover an exponential rule and predict the observation at hour $7$.",
    key: "The transformed heights are $\\log_2 5$ plus $0,2,4,6$. The slope is $1$ and the intercept is $\\log_2 5$. Therefore $\\log_2 y=x+\\log_2 5$ and $y=5(2^x)$. At hour $7$ the prediction is $640$. A rise of one logarithmic unit doubles the original value.",
    check:
      "Label the transformed axis, interpret both coefficients and check the rule against the last observation.",
  },
  {
    id: "3.1.A",
    title: "Build a repeating height graph",
    prompt:
      "A rider starts at a height of 11 meters, moves upward immediately, reaches 19 meters after 3 seconds, and reaches 3 meters after 9 seconds. The motion is sinusoidal. Sketch two full cycles, labeling the heights and times of every extreme and midline crossing.",
    key: "The midline is $11$ and amplitude is $8$. The six seconds between the maximum and minimum are half a period. One model is $h(t)=11+8\\sin(\\pi t/6)$. Plot heights $11,19,11,3,11,19,11,3,11$ at successive multiples of three seconds from $0$ through $24$. Join smoothly.",
    check:
      "Give both scales, show the initial direction and identify two repeated peaks.",
  },
  {
    id: "3.4.A",
    title: "From rotation to two waves",
    prompt:
      "A point moves counterclockwise on the unit circle from $(1,0)$. Make two graphs with angle on the horizontal axis. Plot the horizontal coordinate on one and the vertical coordinate on the other for a full turn. Mark each quarter turn and the angle $\\pi/3$.",
    key: "At the five quarter-turn marks, including both ends, the horizontal coordinates are $1,0,-1,0,1$ and the vertical coordinates are $0,1,0,-1,0$. These give cosine and sine respectively. At $\\pi/3$ the heights are $1/2$ and $\\sqrt{3}/2$. Each wave repeats after $2\\pi$.",
    check:
      "Match the graph heights to coordinate projections and explain why the two peaks occur a quarter turn apart.",
  },
  {
    id: "3.8.A",
    title: "The slope of a rotating ray",
    prompt:
      "Sketch the slope of a ray through the origin as its angle increases from $0$ to $2\\pi$. Use points at multiples of $\\pi/4$. Mark angles where there is no slope and explain the behavior on both sides.",
    key: "Slope is $\\sin x/\\cos x=\\tan x$. At $0,\\pi/4,3\\pi/4,\\pi,5\\pi/4,7\\pi/4,2\\pi$ the values are $0,1,-1,0,1,-1,0$. A vertical ray occurs at $\\pi/2$ and $3\\pi/2$. The slope grows without bound on the left and is unbounded below on the right. Draw each increasing branch separately.",
    check:
      "Show both vertical asymptotes, the signs on each side and why turning by half a revolution repeats a slope.",
  },
  {
    id: "3.12.C",
    title: "Keep every angle",
    prompt:
      "Solve $2\\sin^2 x+\\cos x=1$ on $0≤x<2\\pi$. Rewrite in one trigonometric function and show why the list of solutions is complete.",
    key: "Replace $\\sin^2 x$ with $1-\\cos^2 x$. Simplifying yields $2\\cos^2 x-\\cos x-1=0$, or $(2\\cos x+1)(\\cos x-1)=0$. Cosine is $-1/2$ or $1$. On the unit circle the angles are $0,2\\pi/3,4\\pi/3$. The endpoint $2\\pi$ is excluded.",
    check:
      "Verify both factors. Explain why dividing by either factor could lose a solution.",
  },
  {
    id: "4.5.A",
    title: "An implicit curve with two branches",
    prompt:
      "Sketch $(x-1)^2+4y^2=16$ by solving for both possible values of $y$. Classify each vertical line by how many points of the curve it meets.",
    key: "The branches are $y=±\\sqrt{16-(x-1)^2}/2$. The radicand is positive for $-3<x<5$, giving two intersections. At either endpoint there is one. Outside the closed interval there are none. The ellipse is centered at $(1,0)$ with extreme heights $2$ and $-2$.",
    check:
      "Mark both branches, their shared endpoints and the interval of two intersections.",
  },
  {
    id: "4.7.B",
    title: "Trace two conics",
    prompt:
      "Parametrize the ellipse $(x-1)^2/9+(y+2)^2/4=1$ and the hyperbola $(x-1)^2/9-(y+2)^2/4=1$. Give parameter intervals covering the whole of each curve. Verify your formulas.",
    key: "Use $(1+3\\cos t,-2+2\\sin t)$ over $0≤t<2\\pi$ for the ellipse. For the hyperbola use $(1+3\\sec t,-2+2\\tan t)$ over $-\\pi/2<t<\\pi/2$ and $\\pi/2<t<3\\pi/2$. Secant is positive on the first interval and negative on the second. Tangent takes every real value on each. Substitution uses $\\cos^2 t+\\sin^2 t=1$ and $\\sec^2 t-\\tan^2 t=1$.",
    check:
      "Explain the translations and scales. Include both hyperbola branches and exclude parameter values where a formula is undefined.",
  },
  {
    id: "4.8.C",
    title: "Keep the direction, change the length",
    prompt:
      "Find a unit vector pointing in the same direction as $(6,-8)$. Explain why the same procedure cannot produce a direction for the zero vector.",
    key: "The length is $\\sqrt{36+64}=10$. Divide both coordinates by $10$ to get $(3/5,-4/5)$. Its squared length is $9/25+16/25=1$ and the scale factor is positive. The zero vector has length zero. Dividing by zero is undefined and no direction is specified.",
    check:
      "Verify the length and the sign of the scale factor. Explain the exceptional case.",
  },
  {
    id: "4.13.C",
    title: "Undo two transformations",
    prompt:
      "First stretch horizontally by a factor of $2$, then rotate counterclockwise a quarter turn about the origin. Write the combined rule and its inverse. Recover the point whose image is $(3,8)$. Show what goes wrong if you undo the stretch first.",
    key: "The stretch sends $(x,y)$ to $(2x,y)$ and the rotation gives $(-y,2x)$. Undo the rotation before dividing the first coordinate by two. The inverse sends $(u,v)$ to $(v/2,-u)$, so the original is $(4,-3)$. Reversing the inverse steps instead gives $(8,-3/2)$, which maps to $(3/2,16)$. The inverse of $RS$ is $S^{-1}R^{-1}$.",
    check:
      "Track the coordinates through both maps. Verify the recovered point and the reversed matrix order.",
  },
] as const;
