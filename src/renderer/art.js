// Original 16-unit silhouettes. Only fixed paths and palette values enter the SVG.
const itemArt = (() => {
  const shapes = {
    arrow: "M9 2H15V8L13 6L6 13V15H2V11H4L11 4Z",
    sword: "M7 11L5 9V8L11 2H14V5L8 11Z M3 8H5V10H7V12H9V14H7V13H5V11H3Z",
    pickaxe: "M3 3H5V2H11V3H13V5H14V11H13V9H12V7H10V5H7V4H3Z",
    axe: "M4 3H10V2H12V4H14V10H11V9H9V7H7V5H4Z",
    shovel: "M7 7V5L10 2H14V6L11 9H9Z",
    hoe: "M3 3H10V4H13V7H10V6H8V5H3Z",
    helmet: "M2 12V5H4V3H12V5H14V12H11V8H5V12Z",
    chestplate: "M1 3H5V5H11V3H15V8H13V14H3V8H1Z",
    leggings: "M3 2H13V14H9V8H7V14H3Z",
    boots: "M3 4H7V13H1V10H3Z M10 4H14V10H16V13H10Z",
    shield: "M2 3L8 1L14 3V9L8 15L2 9Z",
    bow: "M2 2H9V3H11V5H13V7H14V14H12V8H11V6H9V5H7V4H2Z",
    crossbow: "M2 3H6L13 10V14H11V11L5 5H2Z",
    trident: "M5 2H7V5L8 6L13 1L15 3L10 8L11 9H14V11H10L5 6Z",
    mace: "M5 4L8 1L15 8L12 11H9L5 7Z",
    elytra: "M1 14V4L6 2L8 5L10 2L15 4V14L11 12L8 7L5 12Z",
    rod: "M2 14L10 2H12L4 15Z M12 10H15V13H12Z",
    shears: "M3 2L8 6L13 2V5L9 9H7L3 5Z M3 9H7V14H3Z M9 9H13V14H9Z",
    stick: "M2 13L12 3L14 5L4 15Z",
    torch: "M5 6V3H7V1H9V3H11V7H5Z",
    apple: "M2 6L5 3L8 5L11 3L14 6V11L11 14L8 13L5 14L2 11Z",
    gem: "M2 6L5 2H11L14 6L8 14Z",
    cube: "M1 5L8 1L15 5V12L8 16L1 12Z"
  };
  const colors = { diamond:"#45ebda", iron:"#e3edf0", golden:"#ffcf45", gold:"#ffcf45",
    netherite:"#aa8cba", stone:"#a5abac", wooden:"#d99655", leather:"#c98049", copper:"#ef936b",
    emerald:"#54de83", apple:"#ff565f", torch:"#ffc443", trident:"#66d8d0", bow:"#db9652",
    crossbow:"#d68d56", stick:"#cf9055", shield:"#bd8a62", elytra:"#ac9fea", dirt:"#ae734b",
    grass:"#89c75c", redstone:"#ff6262", water:"#529bf7", lapis:"#6588ed", coal:"#788393" };
  return name => {
    const parts = name.split(":").pop().split("_");
    const kind = parts.at(-1);
    const shape = Object.hasOwn(shapes, kind) ? kind : ["diamond","emerald"].includes(kind) ? "gem" : "cube";
    const fill = Object.hasOwn(colors, parts[0]) ? colors[parts[0]] : "#a3bdce";
    const grip = ["sword","pickaxe","shovel","axe","hoe","mace","trident","crossbow"].includes(shape);
    const path = (d, color) => `<path d="${d}" fill="${color}"/>`;
    return `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
      ${grip ? path("M1 13L10 4L12 6L3 15Z","#bf7843") : ""}
      ${shape === "torch" ? path("M7 5H9V15H7Z","#bb7846") : ""}
      ${shape === "bow" ? path("M2 3L13 14H12L2 4Z","#dae2e0") : ""}
      ${path(shapes[shape], fill)}
      ${shape === "cube" ? path("M1 5L8 9L15 5L8 1Z","#ffffff45") + path("M8 9L15 5V12L8 16Z","#0005") :
        `<path d="${shapes[shape]}" stroke="#ffffff60" stroke-width=".6" fill="none"/>`}
      ${shape === "sword" ? path("M6 9L12 3H13L7 9Z","#ffffffaa") : ""}
    </svg>`;
  };
})();
