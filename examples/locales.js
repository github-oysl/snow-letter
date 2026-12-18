export const headings = {
  'zh-CN': '圣诞快乐',
  'zh-TW': '聖誕快樂',
  en: 'Merry Christmas',
  ja: 'メリークリスマス',
  ko: '메리 크리스마스',
}
export const presets = {
  'zh-CN': ['致最爱的你', '见字如面', 'For you', 'My Love'],
  'zh-TW': ['致最愛的你', '見字如面', 'For you', 'My Love'],
  en: ['For you', 'My Love', 'Dearest', 'With love'],
  ja: ['大切なあなたへ', '心をこめて', 'For you', 'My Love'],
  ko: ['사랑하는 그대에게', '마음을 담아', 'For you', 'My Love'],
}
const examples = {
  'zh-TW': [
    '親愛的，\n你說，冬天要是下雪就好了。\n我等了好久，索性自己下一場。\n每一片雪裡，都藏著一個\n想和你再過一遍的瞬間。\n聖誕快樂，我的愛。',
    ['想和你一起看的燈火', '這座城裡，最暖的是等你回家的那盞燈。'],
    ['寫在相片背面', '明年冬天，我們去看雪吧。\n第一片落在你肩上的雪，留給我拍。'],
    ['花開的那天', '你在拍花，我在拍你。'],
    ['去看海', '那天風很大，剛好可以靠得近一點。'],
    ['林間漫步', '我們走得很慢，誰都沒有催。'],
    ['路邊的小狗', '牠跟了我們好遠，你還幫牠取了名字。'],
    ['在山頂', '記得那天嗎？雲就在腳下。'],
    ['聽水聲', '瀑布太響，你說的話我其實聽見了。'],
    ['追著餘暉', '還有十分鐘天黑，足夠再牽一會兒手。'],
    ['沒有地圖的午後', '走錯的那段路，後來成了最喜歡的一段。'],
    ['下一場雪', '下一次，我們一起去看真正的雪。'],
  ],
  en: [
    'My love,\nYou wished for snow.\nSo I made some for you.\nEach flake holds a moment\nI want to live again\nwith you.\nMerry Christmas.',
    ['Our city lights', 'My favorite light is the one you leave on for me.'],
    [
      'On the back of this photo',
      'Next winter, let’s go find snow.\nI’ll catch the first flake on your shoulder in a photo.',
    ],
    ['In bloom', 'You photographed the flowers. I photographed you.'],
    ['By the sea', 'The wind gave us an excuse to stand closer.'],
    ['In the woods', 'We took our time. Neither of us was in a hurry.'],
    ['A little friend', 'He followed us so far, you gave him a name.'],
    ['At the summit', 'Remember the clouds beneath our feet?'],
    ['By the falls', 'Even over the roar, I heard what you said.'],
    ['Chasing sunset', 'Ten more minutes of daylight to hold your hand.'],
    ['Without a map', 'Our wrong turn became my favorite part of the walk.'],
    ['The next snowfall', 'Next time, let’s watch the real snow fall together.'],
  ],
  ja: [
    '大切なあなたへ\n雪が降ればいいねって\n言っていたよね。\nだから雪を降らせてみたよ。\nひとひらごとに、もう一度\n過ごしたい時間を込めて。\nメリークリスマス。',
    ['一緒に見たい街の灯り', '一番あたたかいのは、帰りを待つ家の灯り。'],
    [
      '写真の裏に',
      '来年の冬、一緒に雪を見に行こう。\n肩に落ちた最初のひとひらを、写真に残したい。',
    ],
    ['花が咲いた日', '花を撮るあなたを、私は撮っていた。'],
    ['海へ', '風が強くて、少し近づけたね。'],
    ['森の散歩', 'どちらも急がず、ゆっくり歩いた。'],
    ['道で出会った犬', 'ずっとついてくるから、名前をつけてあげたね。'],
    ['山の上で', '足元に雲が広がっていたね。'],
    ['滝の音', 'あのときの言葉、ちゃんと聞こえていたよ。'],
    ['夕日を追って', '日が暮れるまで、もう少し手をつないでいよう。'],
    ['地図のない午後', '道に迷ったところが一番のお気に入り。'],
    ['次の雪', '今度は本物の雪を一緒に見よう。'],
  ],
  ko: [
    '사랑하는 너에게\n눈이 내리면 좋겠다고 했지.\n그래서 너를 위해\n눈을 내려 봤어.\n눈송이마다 다시 함께하고\n싶은 순간을 담았어.\n메리 크리스마스.',
    ['함께 보고 싶은 불빛', '가장 따뜻한 빛은 집에서 기다리는 불빛이야.'],
    ['사진 뒷면에', '내년 겨울에는 함께 눈을 보러 가자.\n네 어깨에 내린 첫 눈송이는 내가 찍을게.'],
    ['꽃이 피던 날', '네가 꽃을 찍을 때 나는 너를 찍었어.'],
    ['바다로', '바람 덕에 조금 더 가까이 설 수 있었지.'],
    ['숲길 산책', '우리 둘 다 서두르지 않고 천천히 걸었지.'],
    ['길에서 만난 강아지', '한참을 따라와서 네가 이름도 지어 줬지.'],
    ['산꼭대기에서', '발아래 구름이 있던 날 기억나?'],
    ['폭포 소리', '물소리가 컸지만 네 말은 다 들렸어.'],
    ['노을을 따라', '해가 지기 전까지 조금 더 손을 잡고 싶었어.'],
    ['지도 없는 오후', '길을 잘못 든 그곳이 제일 좋았어.'],
    ['다음 눈', '다음엔 진짜 눈이 내리는 걸 함께 보자.'],
  ],
}
export function applyLanguage(draft, lang, source) {
  draft.language = lang
  const rows = examples[lang] ?? [
    source.letter,
    ...[...source.gifts, ...source.photos].map((p) => [p.title, p.text]),
  ]
  for (const [key, value] of Object.entries({
    heading: headings[lang],
    inscription: presets[lang][0],
    letter: rows[0],
  })) {
    if (draft.defaults?.includes(key)) draft[key] = value
  }
  for (const item of [...draft.gifts, ...draft.photos]) {
    if (!item.template) continue
    const [title, text] = rows[item.template]
    if (item.defaults.includes('title')) item.title = title
    if (item.defaults.includes('text')) item.text = text
  }
}
export function sample(source, lang) {
  const draft = {
    ...structuredClone(source),
    demo: true,
    defaults: ['heading', 'inscription', 'letter'],
    headingFont: 'auto',
    inscriptionFont: 'auto',
    bodyFont: 'auto',
  }
  ;[...draft.gifts, ...draft.photos].forEach((p, i) => {
    p.template = i + 1
    p.defaults = ['title', 'text']
  })
  applyLanguage(draft, lang, source)
  return draft
}

// Both apps use the same translation rows. Only the studio needs editable draft metadata.
export function localizedStory(source, lang) {
  const rows = examples[lang]
  const translate = (index, title, text) => rows?.[index] ?? [title, text]
  return {
    ...source,
    language: lang,
    heading: headings[lang],
    inscription: presets[lang][0],
    letter: rows ? rows[0].split('\n') : source.letter,
    gifts: source.gifts.map((gift, i) => {
      const [title, text] = translate(1 + i, gift.title, gift.text)
      return { ...gift, title, text }
    }),
    photos: source.photos.map(([id, title, text], i) => [
      id,
      ...translate(1 + source.gifts.length + i, title, text),
    ]),
  }
}
