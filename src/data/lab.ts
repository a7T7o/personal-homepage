export type CatExperiment = {
  key: string;
  version: string;
  name: string;
  status: string;
  playUrl: string;
  summary: string;
  highlights: string[];
  metrics: { label: string; value: string }[];
  images: { file: string; caption: string; alt: string; width: number; height: number }[];
};

export const CAT_EXPERIMENTS: CatExperiment[] = [
  {
    key: 'ds-v3',
    version: 'DS V3 · 当前主线',
    name: '九命炉试炼',
    status: '规则 2.1.2 · 推荐先玩',
    playUrl: 'https://a7t7o.github.io/cat-hero-trial/',
    summary:
      '把“看懂敌人下一步要干什么”做成核心决策：鼠王打出意图牌预告普攻、重击或上发条，玩家在十响之内分配三张牌、护盾与治疗，拆掉发条。',
    highlights: [
      '意图牌 + 目标连线：谁挨打、掉多少血提前算清楚',
      '开局三选一构筑：炽焰（燃烧）/ 铁壁（守反）/ 连击，三套牌组打法不同',
      '第一响内嵌 6 步交互教学，看完就会，也能一键跳过',
    ],
    metrics: [
      { label: '单局时长', value: '约 3–5 分钟 / 10 响' },
      { label: '核心乐趣', value: '读招应对与流派构筑' },
      { label: '操作方式', value: '纯点击 · 手机可玩' },
    ],
    images: [
      {
        file: 'media/lab/cat-v3-battle.webp',
        caption: '战斗实机：鼠王意图牌预告「普攻 32 → 橘猫」，下方手牌选择应对',
        alt: '九命炉试炼战斗画面，鼠王头顶显示普攻32意图与目标线，五张手牌排列在下方',
        width: 1280,
        height: 800,
      },
    ],
  },
  {
    key: 'astra-v2',
    version: 'Astra V2 · 减负重实验',
    name: '风铃小队 · 回风试炼',
    status: '共用指令点 · 先看效果再出牌',
    playUrl: 'https://a7t7o.github.io/cat-hero-trial/astra-v2/',
    summary:
      '针对“算能量、选目标太繁琐”做的减负实验：三只猫共用 3 点指令，点牌先预览伤害与治疗变化，确认无误才花能量；加入护盾减伤预估与属性克制。',
    highlights: [
      '点牌先看效果：像“恢复 0 生命 · 已满血”会直接提示，避免误出牌',
      '三猫共用指令（3/3）：取消逐个角色分配行动点的繁琐操作',
      '敌方招式写明减伤、盾挡与预计失血，结算透明可复盘',
    ],
    metrics: [
      { label: '单局结构', value: '10 回合 · 风铃回风桥' },
      { label: '核心乐趣', value: '轻操作下的连携配合' },
      { label: '操作方式', value: '纯点击 · 手机可玩' },
    ],
    images: [
      {
        file: 'media/lab/cat-v2-battle.webp',
        caption: '回风试炼实机：共用指令 3/3、伤害区间与“恢复 0 生命”预览提示',
        alt: '风铃小队回风试炼战斗画面，显示三猫共用指令、风回风傀与五张手牌预览',
        width: 1280,
        height: 800,
      },
      {
        file: 'media/lab/cat-v2-cover.webp',
        caption: '庭院开始页：风铃小队三伙伴集结',
        alt: '风铃小队庭院开始页，展示三只猫咪伙伴与回风试炼入口',
        width: 1280,
        height: 800,
      },
    ],
  },
  {
    key: 'astra-v1',
    version: 'Astra V1 · 早期原型',
    name: '风铃小队 · 纸牌试炼',
    status: '早期规则基线 · 用于前后对照',
    playUrl: 'https://a7t7o.github.io/cat-hero-trial/astra-v1/',
    summary:
      '同一题材最早的一版回合制基线：固定三人小队对 260 生命的风纸傀，按传统回合制逐张出牌。保留它用来直观对照“加上效果预览与减伤结算前后”的体验差异。',
    highlights: [
      '基线规则：Boss 生命 260，轻风试探招式伤害 39 的线性对抗',
      '无减伤细项面板：保留早期纯粹数值对撞，方便对照 V2 的信息增量',
      '与 V2 同素材不同规则：直观看到同一批角色怎样长出两套战斗系统',
    ],
    metrics: [
      { label: '单局结构', value: '10 回合 · 早期基线' },
      { label: '对照价值', value: '看规则迭代改变了什么' },
      { label: '操作方式', value: '纯点击 · 手机可玩' },
    ],
    images: [
      {
        file: 'media/lab/cat-v1-battle.webp',
        caption: '纸牌试炼实机：早期基线 260 HP 风纸傀与初始手牌',
        alt: '纸牌试炼战斗画面，显示早期基线Boss血量与手牌',
        width: 1280,
        height: 800,
      },
      {
        file: 'media/lab/cat-v1-cover.webp',
        caption: '纸牌试炼庭院页：早期版本包装',
        alt: '纸牌试炼庭院开始页',
        width: 1280,
        height: 800,
      },
    ],
  },
];
