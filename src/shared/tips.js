(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PomoTips = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const BREAK_TIPS = [
    '远眺窗外 20 秒，让睫状肌彻底放松。',
    '站起来伸个懒腰，把双臂举过头顶。',
    '慢慢转一转脖子，左右各停 5 秒。',
    '喝几口温水，顺便离开屏幕走两步。',
    '做 3 次深呼吸：吸气 4 秒，呼气 6 秒。',
    '把肩膀向后绕圈，缓解久坐带来的僵硬。',
    '闭上眼睛轻揉眉心和太阳穴 15 秒。',
    '活动一下手腕和手指，甩甩手放松肌腱。',
    '检查一下坐姿，让背部贴合椅背、双脚平放。',
    '起身去洗把脸，或者看看屋里的绿色植物。'
  ];

  function pickTip(exclude) {
    const pool = exclude ? BREAK_TIPS.filter((t) => t !== exclude) : BREAK_TIPS;
    const list = pool.length > 0 ? pool : BREAK_TIPS;
    return list[Math.floor(Math.random() * list.length)];
  }

  return { BREAK_TIPS, pickTip };
}));
