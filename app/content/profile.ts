export const profile = {
  email: "834455850@qq.com",
  wechat: "心想世程",
  intro: ["我做医药渠道与招商，也写文章、上台演讲。", "这里有一线观察，也有我用 AI 做的小实验。"],
  portrait: "illustration" as "illustration" | "photo",
  portraits: { illustration: "/assets/library.webp", photo: "/assets/portrait.jpg" },
};

export const icons = {
  mail: "M2 5h20v14H2z M2 5l10 8L22 5",
  wechat: "M11 16H8l-4 2 1-4C-2 6 12-2 18 8 M13 19c-8-7 6-15 9-6q1 3-2 5l1 3-4-2z M7 8h.4M12 8h.4M14 14h.4M18 14h.4",
  channels: "M12 9C6-3-1 5 5 16s7-1 9-6 6-9 7-3-5 22-9 8L9 8",
  red: "M3 9v7M7 5v14H5M10 9v7M13 8h6v4M15 5v15M12 12h10v7h-3M21 5h.2",
  douyin: "M14 3h3q0 5 5 5v3q-3 0-5-2v7a7 7 0 1 1-8-7v3a4 4 0 1 0 5 4z",
  facebook: "M14 22v-9h3l1-4h-4V7q0-2 2-2h2V2h-3q-5 0-5 5v2H7v4h3v9",
  instagram: "M8 3h8q5 0 5 5v8q0 5-5 5H8q-5 0-5-5V8q0-5 5-5 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 7h.3",
};

type Entry = { label:string; icon:keyof typeof icons; enabled:boolean } & ({qr:string} | {href:string});
export const socials: Entry[] = [
  {label:"微信公众号", icon:"wechat", qr:"/assets/wechat.jpg", enabled:true},
  {label:"微信视频号", icon:"channels", qr:"/assets/channels.jpeg", enabled:true},
  {label:"小红书", icon:"red", href:"https://www.xiaohongshu.com/user/profile/58b9668d3460943441caca8a", enabled:true},
  {label:"抖音", icon:"douyin", href:"https://www.douyin.com/user/MS4wLjABAAAAdo9ZyuN8RuBagJQaVIP3GLwvvESfNQEJRrY21URGUghuXqH-P25Ts9JHZEKwceKL", enabled:true},
  {label:"Facebook", icon:"facebook", href:"https://www.facebook.com/xiao.bass", enabled:true},
  {label:"Instagram", icon:"instagram", href:"https://www.instagram.com/bass_xiao/", enabled:true},
  {label:"邮箱", icon:"mail", href:"mailto:"+profile.email, enabled:true},
];
