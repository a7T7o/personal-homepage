import { PROJECT_DOCS, type ProjectDoc } from './project-docs';
import { PROJECTS, type Project, type ProjectLink, type ProjectImage, type DesignGroup, type ProjectVideo } from './projects';

export type FeaturedProject = {
  slug: string;
  index: string;
  name: string;
  typeLine: string;
  typeShort: string;
  period: string;
  periodShort: string;
  engine: string;
  role: string;
  summary: string;
  coreGameplay: string;
  groups: DesignGroup[];
  verification: DesignPoint[];
  images: ProjectImage[];
  video?: ProjectVideo;
  playUrl?: string;
  playNote?: string;
  docPdf?: ProjectDoc;
  accent: string;
  tags: string[];
  links: ProjectLink[];
  tier: 'video' | 'playable';
  playBadge?: string;
  cardPoints: string[];
  metricText: string;
};

type DesignPoint = { label: string; text: string };

const bySlug = Object.fromEntries(PROJECTS.map((p) => [p.slug, p])) as Record<string, Project>;

const baseExtras: Record<string, { tier: 'video' | 'playable'; cardPoints: string[]; metricText: string; playBadge?: string }> = {
  sunset: {
    tier: 'video',
    metricText: 'Unity 6 · 02:17 实机演示',
    cardPoints: ['农田开垦到收获全链路反馈', '跨场景存档与世界状态重建', '多 Agent 分工与共享区治理'],
  },
  xunshengzhe: {
    tier: 'video',
    metricText: 'UE5.8 · 06:16 完整流程演示',
    cardPoints: ['传波路线规划与接力解谜', '视觉 / 听声怪物差异化应对', 'Blender 脚本到 UE 自动组装管线'],
  },
  quanyuanneigui: {
    tier: 'video',
    metricText: 'UE5.8 · 05:43 主线演示',
    cardPoints: ['日常工作与秘密委托互相打断', '目击事实驱动的质问回应分支', 'C++ + Slate + JSON 剧情驱动'],
  },
  chalu: {
    tier: 'playable',
    playBadge: '建议电脑键鼠',
    metricText: 'HTML5 互动影游 · 浏览器即玩',
    cardPoints: ['限时窗口与连续 QTE 动作参与', '先前选择改变后续镜头与分支', '10 小时跑通 AI 视频生成管线'],
  },
};

const sunset = bySlug.sunset;
const xun = bySlug.xunshengzhe;
const nei = bySlug.quanyuanneigui;
const chalu = bySlug.chalu;

const catRaw = {
    slug: 'cat-hero',
    tier: 'playable',
    index: '05',
    name: '猫咪英雄 · 九命炉试炼',
    typeLine: '回合制策略卡牌 H5 小游戏',
    typeShort: '回合制策略卡牌 · 网页即玩',
    period: '2026.12',
    periodShort: '2026.12',
    engine: 'TypeScript；Vite；原生 DOM / SVG；WebAudio 合成音效',
    role: '独立设计与开发',
    summary:
      '三猫共用每回合 3 点火籽，在十回合内拆掉 290 血机械鼠王的发条：读准鼠王下回合打谁、打多少，把有限的火籽分给进攻、护盾还是治疗。',
    coreGameplay:
      '三猫固定携带同一套 7 种 12 张牌，无需开局组牌：每回合刷新 3 点火籽，按鼠王意图选择集火、给指定猫立盾或回血；10 回合内击倒鼠王获胜，三猫全倒或超时则失败，结算后可按同一种子一键重开。',
    groups: [
      {
        title: '核心战斗与读招规则',
        points: [
          {
            label: '三猫被动分工',
            text: '橘猫战士（80 血）每回合首次受伤减 2；黑猫刺客（60 血）在鼠王受击前低于半血时直接伤害 +3；白猫祭司（60 血）存活时全队治疗 +2。生存与斩杀顺序因此互相牵动。',
          },
          {
            label: '鼠王意图预告',
            text: '每回合开打前先亮出本回合招式、伤害与锁定线：普攻锁当前血量最高的猫、重击锁最低的猫，血量变化不会改已锁定目标；同时预告下一回合动作，让“这回合救谁”变成明确取舍。',
          },
          {
            label: '火籽与牌效节奏',
            text: '每回合固定 3 点火籽不累积，单回合第 3 张伤害牌起附加连击伤害；火焰爪挂燃烧并享受火克风 1.5 倍，风刃摸牌补节奏，水幕免费小盾还能清除猫身上的燃烧。',
          },
          {
            label: '选牌先预览再结算',
            text: '点牌只选中不扣火籽，卡面与确认区同时给出预计伤害/护盾范围；支援牌默认补给最该保的猫，点另一只活猫可改目标，确认「打出」才落账。',
          },
        ],
      },
      {
        title: '数值平衡与交付验证',
        intro: '围绕“3–5 分钟一局、策略取舍有效”反复跑模拟与试玩调参，而非拍脑袋改数。',
        points: [
          {
            label: '数值定稿依据',
            text: '保留 7 种卡牌基础数值不动，针对固定策略胜率过高的问题，将鼠王生命由 260 调至 290、普攻由 20 调至 68，逼玩家把火籽切分给护盾与治疗。',
          },
          {
            label: '多分辨率与确定性重开',
            text: '横屏宽屏、平板与手机竖屏（<768 独立布局）分别排版；洗牌与伤害随机流分离，固定开局种子 20261215，重开不刷新页面即可复盘同一开局。',
          },
        ],
      },
    ],
    verification: [
      {
        label: '自动规则与 UI 测试',
        text: '规则层、界面层测试与类型检查、产物检查均通过，覆盖锁敌规则、连击计数、护盾上限与回合胜负边界。',
      },
      {
        label: '线上双端实测',
        text: '线上地址在电脑宽屏与手机竖屏（390px）实测可直接点玩：选牌改目标、出牌扣火籽、意图锁定虚线与伤害预览一致，无横向溢出。',
      },
    ],
    images: [
      {
        file: 'media/cat-hero/cover.webp',
        caption: '选牌预览与锁定虚线 · 选中火焰爪先看预计伤害 27 与克制加成，确认「打出」才扣火籽｜线上实机',
        alt: '猫咪英雄战斗中选中火焰爪卡牌上浮高亮，顶部显示预计伤害与鼠王普攻 68 锁定橘猫虚线',
        width: 1280,
        height: 800,
        nature: '实机画面',
      },
      {
        file: 'media/cat-hero/01.webp',
        caption: '出发前备战 · 三猫被动分工与 7 种 12 张固定手牌一目了然｜线上实机',
        alt: '猫咪英雄明亮备战页，橘猫黑猫白猫立绘与被动、九命炉火炉与七张卡面总览',
        width: 1280,
        height: 800,
        nature: '实机画面',
      },
      {
        file: 'media/cat-hero/02.webp',
        caption: '立盾改判生存线 · 水幕给橘猫加 10 护盾，预计失去血量从 66 实时降到 56｜线上实机',
        alt: '给橘猫套上水幕护盾后头顶弹出护盾加 10，鼠王普攻预计失血数值同步下降',
        width: 1280,
        height: 800,
        nature: '实机画面',
      },
      {
        file: 'media/cat-hero/03.webp',
        caption: '火克风 1.5 倍与燃烧结算 · 火焰爪打出 -26 伤害并挂上燃烧持续扣血｜线上实机',
        alt: '火焰爪命中机械鼠王跳出伤害数字与燃烧状态，鼠王血条下降且喵神降临卡面因燃烧增益升攻',
        width: 1280,
        height: 800,
        nature: '实机画面',
      },
    ],
    playUrl: 'https://a7t7o.github.io/cat-hero-demo/',
    playNote: '电脑与手机浏览器均可直接点玩',
    docPdf: PROJECT_DOCS['cat-hero'],
    playBadge: '手机 / 电脑都能玩',
    accent: '#F59E5B',
    tags: ['回合制策略卡牌', '三猫技能分工', 'Boss 意图读招'],
    links: [
      
      { kind: 'repo', label: '查看仓库', href: 'https://github.com/a7T7o/cat-hero-demo' },
    ],
} as unknown as FeaturedProject;

const gudaoRaw = {
    slug: 'gudao',
    tier: 'playable',
    index: '06',
    name: '夺械·谷道',
    typeLine: '中世纪班组护送 PVE · 单人 3D Web Demo',
    typeShort: '中世纪刀盾与器械护送 · 3D',
    period: '2026.12',
    periodShort: '2026.12',
    engine: 'Three.js 单文件 HTML；代码生成模型与贴图；WebAudio 程序化音效',
    role: '独立设计与开发',
    summary:
      '三幕单人 3D 护送原型（敌营夺械 → 岔路三择 → 桥头反夺）：带五名义勇兵潜入或强攻敌营砍断三根锁桩夺下三叠弓床弩，在全谷舆图呈现的北路军道、东南河滩、南路林道三条路线中把它推回己方关门。',
    coreGameplay:
      '四向刀盾攻防与格挡弹反配合班组指令：绕开视锥无声摸哨或惊动警钟硬闯夺取床弩，护送途中下达跟随、推械、迎敌、驻守号令并亲推车辆，在全谷舆图三条路线中抵御扒车与追兵。',
    groups: [
      {
        title: '战斗与护送系统',
        points: [
          {
            label: '四向刀盾与弹反',
            text: '左/右横斩、上劈破盾、下突刺对应四向盾防；防对方向且体力够时免伤，按下右键前 0.2 秒接刀可弹反，持续按住右键会被磨破防。',
          },
          {
            label: '器械控制权争夺',
            text: '没人看守时敌兵会围上来把床弩拖回敌营，拖满 48 米或控制满 75 秒即丢失；头顶亮起失控警报，必须清掉扒车敌兵夺回。',
          },
          {
            label: '班组指令与亲推取舍',
            text: '五名民兵按 1/2/3/4 执行跟随、推械、迎敌、驻守；玩家也能亲自挂车尾推车加快速度，但代价是腾不出手迎击敌人。',
          },
          {
            label: '三路线风险取舍',
            text: '北路可侧坡砍旗断追兵但路远，河滩最短却涉水招致弓手集火推车人，林道无骑兵但路窄且有倒木与伏击。',
          },
        ],
      },
      {
        title: '潜行、指挥与界面',
        points: [
          {
            label: '潜入与正面强攻',
            text: '开局可蹲伏绕开视锥背刺哨兵、无声砍断三根锁桩，也可正面强攻或用飞斧点杀弓手、跳上床弩发射穿透巨矢。',
          },
          {
            label: '刀路牌与血条 HUD',
            text: '敌人出刀时头顶亮四向刀路牌，守对变蓝；重劈警示牌、队友头顶蓝血条与居中主血条让混战态势一眼可读。',
          },
          {
            label: '结算与种子重开',
            text: '按器械完好度与存活民兵人数给出 S / A 评级与得失对照表，支持同种子重开复现或换新种子再来。',
          },
        ],
      },
    ],
    verification: [
      {
        label: '脚本自动化回归',
        text: '纯输入脚本（只调用键鼠输入接口，不改游戏状态）跑通三条路线：北路 S 级（164.3s）、东南河滩 S 级（145.9s）、南路林道 A 级（172.8s，因折损 2 名民兵未达 S 级人数线）。',
      },
      {
        label: '战斗策略测试',
        text: '脚本策略对比验证：按住右键死防龟壳在 3v1 中被磨破防击败；抓弹反窗反击在种子 11、22、33 三局均能击杀 3 敌但仅剩下 34.5–49.9 点血（满血 150），逼玩家真正做攻防判断。',
      },
      {
        label: '单文件离线运行',
        text: '整局封装在一个约 1.1 MB 的 HTML 文件内，模型、贴图、音乐音效全部程序生成，无外部 CDN 依赖，断网双击也能运行。',
      },
    ],
    images: [
      {
        file: 'media/gudao/cover.webp',
        caption: '床弩攻坚 · 砍断三根锁桩夺取三叠弓床弩，四向刀路圈显示劈、刺、左、右与敌人攻击方向｜线上实机',
        alt: '夺械谷道最新实机画面，蓝盾民兵与刀路方向环对准床弩锁桩，敌人头顶刀路提示与班组血条同框',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
      {
        file: 'media/gudao/01.webp',
        caption: '第一幕 · 敌营夺械全景｜五名有名义勇兵班组列阵，潜入窗口与床弩架体、轮轴状态实时可读｜线上实机',
        alt: '敌营夺械第一幕实机全景，赵铁等五名义勇兵状态、敌营床弩血条与三根锁桩距离标记同屏',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
      {
        file: 'media/gudao/02.webp',
        caption: '全谷舆图 · 北路军道 / 东南河滩 / 南路林道三条护送路线风险对比与实时态势｜线上实机',
        alt: 'Tab 键打开的全谷舆图界面，画出三条路线与床弩控制权、兵团号令与敌情追兵信息',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
      {
        file: 'media/gudao/03.webp',
        caption: '班组号令「迎敌」· 一键命令民兵压上迎击周边敌军，头顶尖角刀路与集火指令联动｜线上实机',
        alt: '下达迎敌号令后民兵冲向敌军集火，右上角提示兵团令迎敌战术指令生效',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
      {
        file: 'media/gudao/04.webp',
        caption: '三幕叙事开始页 · 敌营夺械 / 岔路三择 / 桥头反夺与完整键位说明｜线上实机',
        alt: '夺械谷道黑金标题页展示三幕关卡结构与开始行动、随机种子与操作规则入口',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
    ],
    playUrl: 'https://a7t7o.github.io/gudao-play/',
    playNote: '需电脑键盘鼠标（含指针锁定），新标签打开',
    playBadge: '建议电脑键鼠游玩',
    docPdf: PROJECT_DOCS.gudao,
    accent: '#E0B15C',
    tags: ['四向刀盾与弹反', '班组 AI 与器械争夺', 'Three.js 单文件'],
    links: [
      { kind: 'repo', label: '查看仓库', href: 'https://github.com/a7T7o/gudao-play' },
      
    ],
} as unknown as FeaturedProject;

const wrap = (
  p: Project,
  idx: string,
  extra: { tier: 'video' | 'playable'; cardPoints: string[]; metricText: string; playBadge?: string },
): FeaturedProject => ({
  ...p,
  index: idx,
  tier: extra.tier,
  cardPoints: extra.cardPoints,
  metricText: extra.metricText,
  playBadge: extra.playBadge,
});

export const FEATURED_PROJECTS: FeaturedProject[] = [
  wrap(sunset, '01', baseExtras.sunset),
  wrap(xun, '02', baseExtras.xunshengzhe),
  wrap(nei, '03', baseExtras.quanyuanneigui),
  {
    ...chalu,
    index: '04',
    ...baseExtras.chalu,
  },
  {
    ...gudaoRaw,
    index: '05',
    cardPoints: ['四向刀盾与 0.2s 弹反窗口', '器械控制权拉锯与班组指令', '三条护送路线风险取舍'],
    metricText: 'Three.js 3D Demo · 单人护送',
  },
  {
    ...catRaw,
    index: '06',
    cardPoints: ['三猫固定 12 牌与 3 火籽分配', '鼠王意图预告与锁敌取舍', '选牌先预览、改目标再结算'],
    metricText: '回合制卡牌 H5 · 手机电脑即玩',
  },
];

export const FEATURED_BY_SLUG: Record<string, FeaturedProject> = Object.fromEntries(
  FEATURED_PROJECTS.map((p) => [p.slug, p]),
);

export function nextFeaturedProject(slug: string): FeaturedProject {
  const i = FEATURED_PROJECTS.findIndex((p) => p.slug === slug);
  return FEATURED_PROJECTS[(i + 1) % FEATURED_PROJECTS.length];
}

export function getRepoUrl(p: FeaturedProject): string {
  return p.links.find((l) => l.kind === 'repo')?.href || 'https://github.com/a7T7o';
}
