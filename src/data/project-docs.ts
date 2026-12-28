export type ProjectDoc = {
  title: string;
  shortTitle: string;
  catLabel: string;
  pages: number;
  file: string;
};

export const PROJECT_DOCS: Record<string, ProjectDoc> = {
  sunset: {
    title: 'Sunset 系统设计与实现 · 技术策划文档',
    shortTitle: '系统设计与实现文档',
    catLabel: '策划文档',
    pages: 18,
    file: 'files/design/00-sunset/sunset-system-design.pdf',
  },
  xunshengzhe: {
    title: '循声者 · Demo 设计文档',
    shortTitle: '循声者设计文档',
    catLabel: '策划文档',
    pages: 8,
    file: 'files/design/projects/xunshengzhe-design.pdf',
  },
  quanyuanneigui: {
    title: '全员内鬼 · Demo 设计文档',
    shortTitle: '全员内鬼设计文档',
    catLabel: '策划文档',
    pages: 9,
    file: 'files/design/projects/quanyuanneigui-design.pdf',
  },
  chalu: {
    title: '最后一帧·岔路 · 玩法设计总结',
    shortTitle: '岔路玩法设计总结',
    catLabel: '设计总结',
    pages: 5,
    file: 'files/design/projects/chalu-design.pdf',
  },
  gudao: {
    title: '夺械·谷道 · 设计文档',
    shortTitle: '谷道设计文档',
    catLabel: '策划文档',
    pages: 5,
    file: 'files/design/projects/gudao-design.pdf',
  },
  'cat-hero': {
    title: '猫咪英雄 · 数值设计与调研报告',
    shortTitle: '数值设计与调研报告',
    catLabel: '设计报告',
    pages: 6,
    file: 'files/design/projects/cat-hero-numerics.pdf',
  },
};

export const pdfPreviewBase = (file: string) =>
  '/files/previews/' + file.replace(/^files\//, '').replace(/\.pdf$/i, '') + '/';
