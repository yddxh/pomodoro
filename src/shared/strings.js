(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PomoStrings = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  return {
    appName: '番茄钟',
    phases: {
      focus: '专注',
      short: '短休',
      long: '长休',
      extension: '延长专注'
    },
    status: {
      idle: '准备就绪',
      running: '进行中',
      paused: '已暂停'
    },
    buttons: {
      start: '开始',
      pause: '暂停',
      resume: '继续',
      reset: '重置',
      skip: '跳过',
      postpone: '推迟 5 分钟',
      endBreak: '提前结束',
      testSound: '试听',
      continueTimer: '继续',
      restartTimer: '重新开始本番茄'
    },
    tabs: {
      timer: '计时',
      stats: '统计',
      settings: '设置'
    },
    intentPlaceholder: '这个番茄要做什么？（可选）',
    cycleText: (current, total) => `第 ${current}/${total} 个`,
    idleAwayText: (min) => `你离开了 ${min} 分钟`,
    tray: {
      show: '显示窗口',
      hide: '隐藏窗口',
      startPause: '开始 / 暂停',
      skip: '跳过当前阶段',
      reset: '重置',
      mini: '迷你模式',
      quit: '退出',
      tooltipRunning: (phaseLabel, mmss) => `${phaseLabel}中 · 剩余 ${mmss}`,
      tooltipPaused: (phaseLabel, mmss) => `${phaseLabel}已暂停 · 剩余 ${mmss}`,
      tooltipIdle: (phaseLabel) => `${phaseLabel} · 准备就绪`
    },
    notifications: {
      focusDoneTitle: '专注完成！',
      focusDoneBodyShort: (min, tip) => `休息 ${min} 分钟吧 · ${tip}`,
      focusDoneBodyLong: (min) => `辛苦了，享受 ${min} 分钟长休吧`,
      breakDoneTitle: '休息结束',
      breakDoneBody: '准备好开始下一个专注了吗？',
      extensionDoneTitle: '延长结束',
      extensionDoneBody: '回到休息时间，记得活动一下'
    },
    stats: {
      todaySummary: (count, minutes) => `今日 ${count} 个番茄 · 共 ${minutes} 分钟`,
      streakText: (days) => `连续打卡 ${days} 天`,
      weekTitle: '最近 7 天',
      heatmapTitle: '最近 12 周',
      intentsTitle: '今日记录',
      noIntents: '今天还没有已完成的专注记录',
      defaultIntent: '未填写意图'
    },
    settings: {
      sectionTimer: '计时设置',
      focusMin: '专注时长（分钟）',
      shortMin: '短休时长（分钟）',
      longMin: '长休时长（分钟）',
      longEvery: '长休间隔（个番茄）',
      autoStartNext: '阶段结束后自动开始下一阶段',
      sectionNotify: '提醒方式',
      notify: 'Windows 系统通知',
      sound: '提示音',
      volume: '提示音量',
      bringToFront: '结束时窗口弹到前台并闪烁',
      alwaysOnTop: '窗口置顶',
      sectionSmart: '智能与休息',
      idleDetect: '空闲 / 锁屏自动暂停专注',
      idleMin: '空闲阈值（分钟）',
      breakOverlay: '全屏休息遮罩',
      breakOverlayOptions: {
        off: '关闭',
        long: '仅长休',
        all: '所有休息'
      },
      sectionTheme: '外观主题',
      theme: '主题配色',
      followSystem: '跟随系统浅色 / 深色'
    },
    overlay: {
      hintEsc: '按 Esc 暂关遮罩（后台继续计时）',
      postponeLeft: (left) => `推迟 5 分钟（剩 ${left} 次）`,
      postponeNone: '已达推迟上限'
    }
  };
}));
