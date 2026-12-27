export type ProjectLink = {
  kind: 'project' | 'repo' | 'release' | 'video';
  label: string;
  href: string;
};

export type DesignPoint = {
  label: string;
  text: string;
};

export type DesignGroup = {
  title: string;
  intro?: string;
  points: DesignPoint[];
};

export type ProjectImage = {
  file: string;
  caption: string;
  alt: string;
  width: number;
  height: number;
  nature: '实机画面' | '策划案配图';
};

export type ProjectVideo = {
  src: string;
  poster: string;
  duration: string;
  label: string;
  note: string;
  /** 成片本身的倍速：1× 或 2.5× */
  sourceRate: '1×' | '2.5×';
  /** 外部视频页（例如 B 站） */
  externalUrl?: string;
  externalLabel?: string;
};

export type Project = {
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
  /** 浏览器里可直接游玩的独立页面 */
  playUrl?: string;
  playNote?: string;
  /** 首页与作品页分层：旗舰主推 / UE 精选 / HTML 在线试玩 */
  tier?: 'flagship' | 'featured' | 'playable';
  /** 试玩设备提示短标签 */
  playBadge?: string;
  accent: string;
  tags: string[];
  links: ProjectLink[];
};

export const PROJECTS: Project[] = [
  {
    slug: 'sunset',
    tier: 'flagship',
    index: '01',
    name: 'Sunset',
    typeLine: 'Unity 6 2D 像素生活模拟 RPG Demo',
    typeShort: 'Unity 6 像素生活模拟 RPG',
    period: '2025.11 – 2026.04',
    periodShort: '2025.11–2026.04',
    engine: 'Unity 6；C#；多 Agent 协作工作流',
    role: '独立设计与开发',
    summary:
      '学习与复刻《星露谷物语》的核心系统与部分玩法构建，主导复杂系统设计、开发整合、完整流程落地。',
    coreGameplay:
      '以采集、耕种与制作为核心，配合剧情教学与任务引导，让玩家在轻松游玩节奏中探索聚落与养成。',
    groups: [
      {
        title: '生活模拟系统',
        points: [
          {
            label: '农田操作反馈',
            text: '覆盖开垦、播种、浇水与收获；用目标格预览和待做队列，让操作的目标、顺序与结果可见。',
          },
          {
            label: '背包与箱子',
            text: '以堆叠、拆分与快捷转移衔接随身携带和集中储物；箱子可被敲动，移动后同步改变通路。',
          },
          {
            label: '跨场景存档',
            text: '保存玩家、背包、箱内物品与场景对象状态，读档重建增删物件，支持切场后接续已有进度。',
          },
          {
            label: '天气与遮挡',
            text: '联动天气、云影与树影，区分林外仅淡出挡视单树、林内整片渐隐，避免树冠遮住角色。',
          },
          {
            label: '导航与剧情',
            text: '物件变化后更新导航，避免沿旧路线受阻；剧情导演协调 NPC 引导、对话与首日事件。',
          },
        ],
      },
      {
        title: '多 Agent 协作工作流',
        intro: '按模块组织分工，建立修改边界、共享区防冲突、隔离开发与统一验收流程。',
        points: [
          {
            label: '模块分工',
            text: '将农田、NPC、导航等拆成有依赖的任务，明确修改范围，跟踪设计、实现、自测与返修。',
          },
          {
            label: '共享区治理',
            text: '共享场景保持唯一写者，将线程分级，总控统筹资源，按需用 Worktree 隔离、Git 留回退点。',
          },
          {
            label: '工具与验收',
            text: '搭建 MCP + Cli 高速工作流，配合脚本和编辑器工具完成重复批量工作、自检、返工与合入。',
          },
        ],
      },
    ],
    verification: [],
    images: [
      {
        file: 'media/sunset/cover.webp',
        caption: 'Day1 河岸与旧屋｜实机画面',
        alt: '像素风河岸场景，可见木桥、流水、旧屋与屋前的工作台',
        width: 1600,
        height: 900,
        nature: '实机画面',
      },
      {
        file: 'media/sunset/01.webp',
        caption: '聚落与村民｜实机画面',
        alt: '像素风聚落广场上分布着多位村民，地面有石砖路与花丛',
        width: 1600,
        height: 900,
        nature: '实机画面',
      },
      {
        file: 'media/sunset/02.webp',
        caption: '对话气泡｜实机画面',
        alt: '河岸场景中一名角色头顶弹出对话气泡，旁边站着其他角色与工作台',
        width: 1600,
        height: 900,
        nature: '实机画面',
      },
      {
        file: 'media/sunset/03.webp',
        caption: 'Day1 开场｜实机画面',
        alt: 'Day1 开场的村庄广场，石砖路通向屋门，多位村民分散在广场上',
        width: 1600,
        height: 900,
        nature: '实机画面',
      },
    ],
    video: {
      src: 'media/video/sunset.mp4',
      poster: 'media/sunset/cover.webp',
      duration: '02:17',
      label: '演示视频',
      note: '成片原速',
      sourceRate: '1×',
      externalUrl: 'https://www.bilibili.com/video/BV16Ed1BAEun/',
      externalLabel: '在 B 站观看',
    },
    accent: '#FFC46B',
    tags: ['生活模拟', '跨场景存档', '多 Agent 协作'],
    links: [
      { kind: 'repo', label: 'GitHub 仓库', href: 'https://github.com/a7T7o/Sunset' },
      {
        kind: 'release',
        label: '下载 Windows 试玩包',
        href: 'https://github.com/a7T7o/Sunset/releases/latest',
      },
      { kind: 'video', label: '完整演示（B 站）', href: 'https://www.bilibili.com/video/BV16Ed1BAEun/' },
    ],
  },
  {
    slug: 'xunshengzhe',
    tier: 'featured',
    index: '02',
    name: '循声者',
    typeLine: 'UE5.8 第三人称战斗解谜 Demo',
    typeShort: 'UE5.8 第三人称战斗解谜',
    period: '2026.11 – 2026.12',
    periodShort: '2026.11–12',
    engine: 'UE5.8；Blender 脚本生成地形与机关，经 FBX 自动组装',
    role: '独立设计与开发',
    summary:
      '参考《最后生还者》系列，学习其怪物设计、关卡动线等内容，加入新的战斗与解密手段并完成 Demo。',
    coreGameplay:
      '玩家观察场景，规划波的发射、转接与命中路线，借场景道具或怪物来接力，解开机关、打通前路。',
    groups: [
      {
        title: '游戏设计',
        points: [
          {
            label: '策略循环',
            text: '先观察距离、遮挡与目标状态，再规划并预览传波路线，接着发波验证后按反馈调整站位或接力点。',
          },
          {
            label: '能力复用',
            text: '逐步加入新规则、组合已学规则，让玩家迁移已有经验反复验证，完成机关解密、破障与应对敌人。',
          },
          {
            label: '怪物巧用',
            text: '视觉敌人追踪冲撞，听声敌人巡逻扑击；玩家可用选择多种手段，利用或者击败敌人完成解密。',
          },
          {
            label: '动线与引导',
            text: '按剧情目标编排区域开放与探索动线，结合 POI 地标、sequencer 镜头展示，引导观察和探索。',
          },
          {
            label: '跨区机关',
            text: '以传递波联动各区机关，让玩家根据水位、浮筏与供电状态推演一处操作如何改变远端通路。',
          },
          {
            label: '任务与剧情',
            text: '由末班车失联引出求援，沿断桥绕湖、井底探索、断崖追查线索，并亲手发出信号完成求救结局。',
          },
        ],
      },
    ],
    verification: [
      {
        label: '设计验证',
        text: '由手绘地图、场景描述推进至白盒搭建，递进设计与验证区域目标、玩家动线与跨区机关解法。',
      },
      {
        label: '技术落地',
        text: '搭建支持场景与机制并行管线，用 Blender 脚本生成地形与机关，经 FBX 导入 UE5.8 自动组装。',
      },
    ],
    images: [
      {
        file: 'media/xunshengzhe/cover.webp',
        caption: '山谷区域总览｜策划案配图',
        alt: '《循声者》山谷区域俯视总览，可见河道、桥梁、建筑与供电设施',
        width: 1180,
        height: 638,
        nature: '策划案配图',
      },
      {
        file: 'media/xunshengzhe/01.webp',
        caption: '共鸣门｜实机画面',
        alt: '角色站在共鸣门前，画面右上角显示任务提示「循着喊声，去左边屋檐下找守夜人」',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
      {
        file: 'media/xunshengzhe/02.webp',
        caption: '浮筏桥｜实机画面',
        alt: '角色背对镜头走在浮筏桥上，桥面铺有铁轨，远处是通往井下的升降梯',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
    ],
    video: {
      src: 'media/video/xunshengzhe.mp4',
      poster: 'media/xunshengzhe/01.webp',
      duration: '06:16',
      label: '完整流程演示',
      note: '成片 2.5× 速剪',
      sourceRate: '2.5×',
    },
    accent: '#8FD6B4',
    tags: ['战斗解谜', '传波路线', '跨区机关'],
    links: [
      { kind: 'project', label: '独立项目主页', href: 'https://a7t7o.github.io/xunshengzhe/' },
      { kind: 'repo', label: 'GitHub 仓库', href: 'https://github.com/a7T7o/xunshengzhe' },
      {
        kind: 'release',
        label: 'Release · showcase-20261220',
        href: 'https://github.com/a7T7o/xunshengzhe/releases/tag/showcase-20261220',
      },
    ],
  },
  {
    slug: 'quanyuanneigui',
    tier: 'featured',
    index: '03',
    name: '全员内鬼',
    typeLine: 'UE5 第三人称办公室潜入解谜 Demo',
    typeShort: 'UE5 办公室潜入解谜',
    period: '2026.11 – 2026.12',
    periodShort: '2026.11–12',
    engine: 'UE5.8 C++；Slate；JSON 驱动；HTML 全量交互原型',
    role: '独立设计与开发',
    summary:
      '借鉴《天国拯救》的自由与剧情穿插节奏、目击质问设计，结合办公室工作与秘密委托构建可玩 Demo。',
    coreGameplay:
      '玩家以策划工作掩护秘密委托，通过聊天与企微通讯，引导或利用同事完成任务、应对目击与质问。',
    groups: [
      {
        title: '剧情与关卡设计',
        points: [
          {
            label: '剧情设定',
            text: '疲惫策划加班入梦，从代人传话卷入身份被冒用的危机，最终由物件线索辨认委托者。',
          },
          {
            label: '任务节奏',
            text: '让交接、催稿、会议等正常工作与秘密委托相互打断，在危机与喘息之间形成紧张起伏。',
          },
          {
            label: '关卡设计',
            text: '复用同一层办公楼的工位、走廊和会议区，随任务、信息与人物关系变化更新目标和风险。',
          },
          {
            label: '失败反馈',
            text: '按超时、目击等失败原因提供针对性提示与重试方向，帮助玩家看懂问题、调整下一步。',
          },
        ],
      },
      {
        title: 'NPC 设计',
        intro: '为策划组及跨岗位同事设计各自的职务背景、关系与个人事务。',
        points: [
          {
            label: '日程与交互',
            text: '按剧情阶段编排工作、会议、离席与回座，玩家通过交付工作产出或企微，支开或引导关键同事。',
          },
          {
            label: '目击与质问',
            text: '依据人物位置、视线与遮挡安排发现条件，借座、取物等秘密行动可能引来质问或报告。',
          },
          {
            label: '聊天与回应系统',
            text: '参考《天国拯救》按目击事实设计回应分支，将获取信息、解释脱身或反击与任务风险相连。',
          },
        ],
      },
    ],
    verification: [
      {
        label: '原型验证',
        text: '以 HTML 制作手机 / 电脑全量交互原型，并设计日程编排器，辅助验证消息流程与 NPC 行动安排。',
      },
      {
        label: '工程实现',
        text: '以 UE5.8 C++ 实现交互与阶段逻辑，用 Slate 搭建设备界面、JSON 驱动主要剧情条件与分支。',
      },
    ],
    images: [
      {
        file: 'media/quanyuanneigui/cover.webp',
        caption: '例会开场｜实机画面',
        alt: '办公室例会场景，同事围坐长桌，右侧投影屏幕显示「星海旅人」',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
      {
        file: 'media/quanyuanneigui/01.webp',
        caption: '企微聊天界面｜实机画面',
        alt: '游戏内电脑屏幕上的企微聊天窗口，显示开发对接群的对话与附件选项',
        width: 960,
        height: 540,
        nature: '实机画面',
      },
      {
        file: 'media/quanyuanneigui/02.webp',
        caption: '会议桌交付｜实机画面',
        alt: '会议室长桌旁，玩家角色站在同事身边，画面下方显示递交通知和同事对话',
        width: 960,
        height: 540,
        nature: '实机画面',
      },
    ],
    video: {
      src: 'media/video/quanyuanneigui.mp4',
      poster: 'media/quanyuanneigui/cover.webp',
      duration: '05:43',
      label: '完整主线演示',
      note: '成片 2.5× 速剪',
      sourceRate: '2.5×',
    },
    accent: '#FF9270',
    tags: ['潜入解谜', '目击质问', '日程编排'],
    links: [
      { kind: 'project', label: '独立项目主页', href: 'https://a7t7o.github.io/quanyuanneigui/' },
      { kind: 'repo', label: 'GitHub 仓库', href: 'https://github.com/a7T7o/quanyuanneigui' },
      {
        kind: 'release',
        label: 'Release · showcase-20261220',
        href: 'https://github.com/a7T7o/quanyuanneigui/releases/tag/showcase-20261220',
      },
    ],
  },
  {
    slug: 'chalu',
    tier: 'playable',
    index: '04',
    name: '最后一帧·岔路',
    typeLine: 'AIGC 互动影游 Demo',
    typeShort: 'AIGC 互动影游',
    period: '2026.10 – 2026.10',
    periodShort: '2026.10',
    engine: 'AI 视频生成管线；HTML / JavaScript 状态机；双视频槽',
    role: '独立设计与开发',
    summary:
      '借鉴《底特律：变人》的限时选择与《暴雨》的动作交互，设计雨夜送药互动影游。',
    coreGameplay:
      '玩家在雨夜送药途中作限时选择，以组合操作完成扶车，且先前行为会改变后续选项与镜头。',
    groups: [
      {
        title: '互动设计',
        points: [
          {
            label: '分支后果',
            text: '剧情中扶人会影响后续车辆是否让行，带猫会改变取药时的镜头，不同选择均回归主线结局。',
          },
          {
            label: '动作参与',
            text: '将连续动作拆解映射为键鼠输入与鼠标移动，完整设计连续动作中松手失误、阶段回退的全量演出。',
          },
        ],
      },
      {
        title: '制作管线',
        intro:
          '10 小时内搭建 AI 视频生成管线并跑通全流程，完成提示词架构优化与中间审核工具设计。',
        points: [
          {
            label: '分段与生成',
            text: '按镜头、动作和首尾状态建立字段表并组合提示词，用参考图与首尾帧约束连续性。',
          },
          {
            label: '审核与返修',
            text: '逐段核对人物、车辆、天气与镜头接缝，标记问题、回查提示词并追踪返修复核。',
          },
          {
            label: '机检与验收',
            text: '人工制定内容与接缝标准，机器读图初筛、程序检查格式与解码，再由人工复核裁定。',
          },
        ],
      },
    ],
    verification: [
      {
        label: '技术落地',
        text: '用 HTML / JavaScript 状态机管理分支与 QTE 阶段，以双视频槽衔接本地预生成素材。',
      },
    ],
    images: [
      {
        file: 'media/chalu/cover.webp',
        caption: '路口选择｜实机画面',
        alt: '雨夜摩托车第一视角停在路口，左侧通往隧道、右侧通往大桥，画面出现「左·隧道」「右·大桥」选项',
        width: 1440,
        height: 856,
        nature: '实机画面',
      },
      {
        file: 'media/chalu/01.webp',
        caption: '水坑与等车人｜实机画面',
        alt: '雨夜街道积水旁出现「慢慢刹车，开过去」的限时选项，路边有人抱着孩子等车',
        width: 1440,
        height: 856,
        nature: '实机画面',
      },
      {
        file: 'media/chalu/02.webp',
        caption: '猫支线｜实机画面',
        alt: '角色蹲在隧道里抚摸橘猫，身旁停着摩托车',
        width: 1440,
        height: 856,
        nature: '实机画面',
      },
      {
        file: 'media/chalu/03.webp',
        caption: '扶车动作分镜｜策划案配图',
        alt: '四格分镜展示 0 秒到 3 秒连续扶车动作的第一视角变化，每格标有时间码',
        width: 800,
        height: 540,
        nature: '策划案配图',
      },
    ],
    playUrl: 'https://a7t7o.github.io/chalu-play/',
    playNote: '建议桌面端键鼠体验',
    playBadge: '桌面键鼠可玩',
    accent: '#7FA8FF',
    tags: ['限时选择', '分支后果', 'AIGC 管线'],
    links: [
      { kind: 'project', label: '独立项目主页', href: 'https://a7t7o.github.io/chalu/' },
      { kind: 'repo', label: 'GitHub 仓库', href: 'https://github.com/a7T7o/chalu' },
      {
        kind: 'release',
        label: 'Release · showcase-20261220',
        href: 'https://github.com/a7T7o/chalu/releases/tag/showcase-20261220',
      },
    ],
  },
  {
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
        caption: '战斗主界面 · 鼠王普攻 68 锁定橘猫，手牌与火籽一目了然｜线上实机',
        alt: '猫咪英雄战斗画面，三只猫面对 290 血机械鼠王，顶部意图预告普攻 68 锁定橘猫，下方五张手牌可打出',
        width: 1280,
        height: 800,
        nature: '实机画面',
      },
      {
        file: 'media/cat-hero/01.webp',
        caption: '出发前备战 · 三猫被动与本次携带的 7 种 12 张牌｜线上实机',
        alt: '猫咪英雄出发前备战页，橘猫战士、黑猫刺客、白猫祭司被动说明与十二张卡牌总览',
        width: 1280,
        height: 800,
        nature: '实机画面',
      },
      {
        file: 'media/cat-hero/02.webp',
        caption: '选牌预览与支援改目标 · 给白猫立盾，确认「打出」才扣火籽｜线上实机',
        alt: '选中铁尾防御后点击白猫改目标，右侧显示白猫实际增加 12 护盾与打出按钮',
        width: 1280,
        height: 800,
        nature: '实机画面',
      },
      {
        file: 'media/cat-hero/03.webp',
        caption: '内置六页图文规则说明 · 新手不看外部文档也能上手｜线上实机',
        alt: '游戏内“这怎么玩”规则说明弹层，左侧示意图右侧规则要点，共六页',
        width: 1280,
        height: 800,
        nature: '实机画面',
      },
    ],
    playUrl: 'https://a7t7o.github.io/cat-hero-demo/',
    playNote: '电脑与手机浏览器均可直接点玩',
    playBadge: '手机 / 电脑都能玩',
    accent: '#F59E5B',
    tags: ['回合制策略卡牌', '三猫技能分工', 'Boss 意图读招'],
    links: [
      { kind: 'project', label: '在线试玩页', href: 'https://a7t7o.github.io/cat-hero-demo/' },
      { kind: 'repo', label: '源码与说明仓库', href: 'https://github.com/a7T7o/cat-hero-demo' },
    ],
  },
  {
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
      '带五名民兵夜袭敌营砍桩夺弩，在北路、河滩、林道三条路里选一条把三叠弓床弩推回关门。敌人会扒车倒推抢控制权，也会按刀路出招逼你换防。',
    coreGameplay:
      '四向刀盾攻防与格挡弹反配合班组指令：潜入或强攻夺取床弩，护送途中用跟随、推械、迎敌、驻守指令和亲推车辆，在三条路线中抵御反击并把器械送达。',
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
        caption: '河滩涉水合推 · 三叠弓床弩护送｜实机画面',
        alt: '蓝旗三叠弓床弩涉水过河滩芦苇荡，主角车尾推车高亮，队友头顶蓝色血条同框',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
      {
        file: 'media/gudao/01.webp',
        caption: '黑金三幕开始页｜实机画面',
        alt: '夺械谷道黑金风格开始页与敌营夺械、岔路三择、桥头反夺三幕卡',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
      {
        file: 'media/gudao/02.webp',
        caption: '第一幕 · 敌营锁桩夺械｜实机画面',
        alt: '敌营第一幕场景中锁桩金菱标记与砍桩引导提示',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
      {
        file: 'media/gudao/03.webp',
        caption: '四向刀路牌与班组血条 HUD｜实机画面',
        alt: '第二幕战斗中头顶刀路牌、重劈警示牌与队友蓝血条 HUD 同框',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
      {
        file: 'media/gudao/04.webp',
        caption: '敌方扒车倒推与失控警报｜实机画面',
        alt: '敌兵扒车倒推并插红旗，界面出现倒退米数与失控倒计时警报',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
      {
        file: 'media/gudao/05.webp',
        caption: 'S 级护送结算与种子重开｜实机画面',
        alt: '北路 S 级护送结算对照表、得失复盘与新种子重开按钮',
        width: 1280,
        height: 720,
        nature: '实机画面',
      },
    ],
    playUrl: 'https://a7t7o.github.io/gudao-play/',
    playNote: '需电脑键盘鼠标（含指针锁定），新标签打开',
    playBadge: '建议电脑键鼠游玩',
    accent: '#E0B15C',
    tags: ['四向刀盾与弹反', '班组 AI 与器械争夺', 'Three.js 单文件'],
    links: [
      { kind: 'repo', label: 'GitHub 仓库', href: 'https://github.com/a7T7o/gudao-play' },
      { kind: 'project', label: '独立试玩页', href: 'https://a7t7o.github.io/gudao-play/' },
    ],
  },
];

export const PROJECT_BY_SLUG: Record<string, Project> = Object.fromEntries(
  PROJECTS.map((p) => [p.slug, p]),
);

export function nextProject(slug: string): Project {
  const i = PROJECTS.findIndex((p) => p.slug === slug);
  return PROJECTS[(i + 1) % PROJECTS.length];
}
export const TIER_META = {
  flagship: { no: '01', label: '主推 · 完整系统', en: 'Flagship' },
  featured: { no: '02', label: '引擎作品 · UE5', en: 'Engine Demos' },
  playable: { no: '03', label: 'HTML · 浏览器直接玩', en: 'Play in Browser' },
} as const;
