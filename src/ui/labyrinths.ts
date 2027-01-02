// The original labyrinth files and their textures, generated from the resources folder
import l0 from "../../resources/laby/laby1.iv";
import l1 from "../../resources/laby/laby2.iv";
import l2 from "../../resources/laby/laby3.iv";
import l3 from "../../resources/laby/laby4.iv";
import l4 from "../../resources/laby/laby5.iv";
import l5 from "../../resources/laby/laby6.iv";
import l6 from "../../resources/laby/laby7.iv";
import l7 from "../../resources/laby/laby8.iv";
import l8 from "../../resources/laby/laby9.iv";
import l9 from "../../resources/laby/laby10.iv";
import l10 from "../../resources/laby/laby+1.iv";
import l11 from "../../resources/laby/laby+2.iv";
import l12 from "../../resources/laby/laby+3.iv";
import l13 from "../../resources/laby/laby+4.iv";
import l14 from "../../resources/laby/laby+5.iv";
import l15 from "../../resources/laby/laby+6.iv";
import l16 from "../../resources/laby/laby+7.iv";
import l17 from "../../resources/laby/laby+8.iv";
import l18 from "../../resources/laby/laby+9.iv";
import l19 from "../../resources/laby/laby+10.iv";
import l20 from "../../resources/laby/laby+11.iv";
import l21 from "../../resources/laby/laby+12.iv";
import bluerock from "../../resources/textures/bluerock.png";
import brick from "../../resources/textures/brick.png";
import moonrock from "../../resources/textures/moonrock.png";
import river from "../../resources/textures/river.png";
import wall from "../../resources/textures/wall.png";
import wood from "../../resources/textures/wood.png";

export const LABYRINTHS: Record<string, string> = {
  "laby1": l0,
  "laby2": l1,
  "laby3": l2,
  "laby4": l3,
  "laby5": l4,
  "laby6": l5,
  "laby7": l6,
  "laby8": l7,
  "laby9": l8,
  "laby10": l9,
  "laby+1": l10,
  "laby+2": l11,
  "laby+3": l12,
  "laby+4": l13,
  "laby+5": l14,
  "laby+6": l15,
  "laby+7": l16,
  "laby+8": l17,
  "laby+9": l18,
  "laby+10": l19,
  "laby+11": l20,
  "laby+12": l21,
};

// Colors of the textures in the plan of the editor
export const PLAN_COLORS: Record<string, string> = {
  "": "#b9b9b9", bluerock: "#5a7fa8", brick: "#b4573f", moonrock: "#8d8d84", river: "#4f8f86", wall: "#c9b48f", wood: "#a8743d",
};

export const TEXTURES: Record<string, string> = { bluerock, brick, moonrock, river, wall, wood };
