// Editorial choices only. Titles and summaries come from the public article catalog.
export const picks = [
  { slug: "ai-cognitive-delegation", art: "/assets/think.svg", breakAfter: "，" },
  { slug: "learning-to-become-a-learner", art: "/assets/learn.svg", breakAfter: "学习" },
];
export const storySlug = "what-i-learned-at-cpu";
export const methodSlug = "pharma-review-with-ai";
export const fieldNotes: Record<string,string> = {
  "ai-brain": "从一个英语单词开始",
  "biz-enablement": "如何问出下一步",
  "club-ops": "在台上练表达，在台下练倾听",
  "pharma-orange": "医药人的一线观察",
};
export const media = {
  bull: { title: "牛鞭效应", src: "/assets/bullwhip.png", art: "/assets/bull.svg",
    summary: "顾客多买两包纸尿裤，工厂为什么要多开一条产线？" },
  trial: { title: "换一把尺子", src: "/assets/ruler.html",
    summary: "给老城做一张声音地图，算是个好点子吗？" },
  film: { title: "尾巴的重量", src: "/assets/tail-weight.mp4" },
};
export const visit = {
  title: "拜访后的三问",
  quote: "“你先把资料发给我吧。”",
  prompt: "对方愿意收资料，意味着他有兴趣吗？试着把听到的话和自己的推断分开。",
  steps: [
    ["观察", "我听见了什么？", "对方要我先发资料。我们还没约下一次见面的时间。"],
    ["判断", "我加了什么解释？", "“他对方案很感兴趣”是我的推测。这句话还不足以说明他愿意合作。"],
    ["验证", "下一步怎么验证？", "发资料之前，先问一句：“您最想先了解哪一部分？我把相关的两页标出来。”"],
  ],
};
