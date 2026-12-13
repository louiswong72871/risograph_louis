/**
 * 孔版頁可用的對比圖，檔案在 public/studio，用 studioImage() 引用。
 *
 * 只收沒有浮水印、沒有別家工作室名稱、也沒有他人簽名版次的圖。
 * 這次沒有收進網站的原檔：
 * - 幾何版畫印有 RISOTTO，並標版次 3/100
 * - 整張帶 PREVIEW 浮水印的風景效果圖
 * - 另一家工作室的牆面與印刷機
 * - 簽名版畫「I LIKE MYSELF」，版次 7/100
 * - 平鋪照片裡有 Ortiz、ROMA 等別人的包裝
 */
export const printContrasts = {
  stencil: {
    file: "contrast-stencil.jpg",
    alt: "螢光粉與青綠的孔版插圖，三台圓眼機器並排",
  },
  registration: {
    file: "contrast-registration.jpg",
    alt: "孔版印件近拍，看得見油墨顆粒和套色邊緣",
  },
  ink: {
    file: "contrast-ink.jpg",
    alt: "平塗專色的飲料包裝插圖",
  },
  tone: {
    file: "contrast-tone.jpg",
    alt: "粉與藍的海底插圖，深淺靠線條疏密",
  },
  coloring: {
    file: "contrast-coloring.jpg",
    alt: "黃與藍疊印的速遞機車插圖",
  },
  preview: {
    file: "contrast-preview.jpg",
    alt: "螢光色塊組成的飛碟海報",
  },
} as const;

export type PrintContrastId = keyof typeof printContrasts;
