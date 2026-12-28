export interface HeroQuote {
  lines: string[];
  source: string;
}

// 全部为可考据的真实名人名言，不署虚构的「我的设计起点 / 设计信条」
export const HERO_QUOTES: HeroQuote[] = [
  { lines: ['游戏是一系列', '有趣的选择。'], source: '席德·梅尔（Sid Meier）· GDC 1989' },
  { lines: ['乐趣，不过是', '“学习”的另一个名字。'], source: '拉尔夫·科斯特《游戏设计趣味理论》' },
  { lines: ['好点子不能乱塞，', '想法之间要彼此呼应。'], source: '宫本茂 · 1992 年《塞尔达传说》访谈' },
  { lines: ['玩家看不懂后果，', '选择也就不好玩了。'], source: '席德·梅尔 · GDC 2012 演讲' },
];
