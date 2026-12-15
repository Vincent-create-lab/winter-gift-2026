// 所有个性化内容都集中在这个文件里。替换照片/音乐只需把文件放进 assets/ 后改下面路径。
export const GIFT_CONFIG = {
  // 收礼人与送礼人称呼
  recipientName: "亲爱的你",
  senderName: "一直陪着你的我",

  // 开启页与主题文案
  openingLine: "有一份礼物正在路上…",
  themeTitle: "Happy Birthday & Merry Christmas",
  year: "2026",

  // 围巾相关配置
  // 内置冬日配色预设："camel"（暖驼格纹） | "burgundy"（圣诞酒红） | "oatmeal"（静奢燕麦）
  scarfStyle: "camel",
  scarfMonogram: "Forever · 2026",
  scarfQuote: "想把整个冬天的温暖，都绕在你身边",
  // 若有真实围巾照片，请放到 assets/scarf.jpg 并改为 "./assets/scarf.jpg"；留空则使用精致羊绒格纹纹理
  scarfTexture: "",

  // 双段背景音乐（留空则使用内置立体声八音盒：前期《We Wish You a Merry Christmas》，拆开礼盒后无缝切换《生日快乐歌》）
  christmasBgmUrl: "",
  birthdayBgmUrl: "",
  // 向下兼容旧版单曲配置（若设置且未单独指定双曲，则全流程使用该曲）
  bgmUrl: "",

  // 圣诞树上挂载的合照（把照片放入 assets/photos/ 后按如下格式填写，留空则显示默认纪念卡片）
  // 示例：
  // photos: [
  //   { src: "./assets/photos/1.jpg", caption: "那年冬天的第一场雪" },
  //   { src: "./assets/photos/2.jpg", caption: "一起吃的第一顿火锅" }
  // ],
  photos: [],

  // 是否在顶部显示「添加照片」按钮（方便现场临时加图；也可以通过 URL 加 ?upload=1 临时开启）
  showUploadButton: false,

  // 结尾信件内容（每项为一段，会逐字浮现）
  letterTitle: "生日快乐，也祝你圣诞快乐",
  letterLines: [
    "写给亲爱的你：",
    "很幸运，你的生日总和冬天的浪漫撞个满怀。",
    "愿新的一岁，夜空里的每一颗星都为你亮着，",
    "吹灭蜡烛时许下的愿望，都能慢慢发芽成真。",
    "冬天或许有点冷，但这条围巾替我先拥抱你——",
    "生日快乐，也祝你圣诞快乐，往后岁岁常欢愉。"
  ]
};
