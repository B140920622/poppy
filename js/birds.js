// Тоглогчийн сонгох шувуунууд. Физик, hitbox бүгдэд ижил; зөвхөн дүрслэл ялгаатай.
export const BIRDS = {
  // Цасны шувуу: цагаан сэвсгэр, ягаан хацар
  snow: {
    body: ["#ffffff", "#fbfbfe", "#d9dce9"],
    wing: "#f2f3f8", wingTip: null, tail: "#e9ebf3",
    beak: "#4a3a42", cheek: "rgba(255,140,160,0.6)",
  },
  // Самурай шувуу: улаан нүүр, хар орой, толгойн цагаан тууз
  samurai: {
    body: ["#ffffff", "#fdf4f1", "#e4d3d3"],
    wing: "#f7f4f4", wingTip: "#2a2233", tail: "#2a2233",
    beak: "#f2b43a", cheek: null,
    face: "#d83a3a", cap: "#2a2233", headband: true, brow: true,
  },
};
export const BIRD_IDS = Object.keys(BIRDS);
