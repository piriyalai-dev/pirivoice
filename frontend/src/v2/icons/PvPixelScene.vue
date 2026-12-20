<script setup lang="ts">
import { onMounted, ref } from 'vue'

withDefaults(
  defineProps<{
    canvasId?: string
  }>(),
  {
    canvasId: 'campus',
  },
)

const canvasEl = ref<HTMLCanvasElement | null>(null)

function drawCampus(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')
  if (!c) return
  let s = 72
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  const b = (x: number, y: number, w: number, h: number, fill: string | CanvasGradient) => {
    c.fillStyle = fill
    c.fillRect(Math.floor(x), Math.floor(y), w, h)
  }

  const g = c.createLinearGradient(0, 0, 0, 70)
  g.addColorStop(0, '#83cff3')
  g.addColorStop(0.8, '#ffefd2')
  b(0, 0, 222, 84, g)

  const clouds: Array<[number, number]> = [
    [58, 22],
    [105, 12],
    [185, 17],
    [135, 29],
    [199, 6],
  ]
  for (const [x, y] of clouds) {
    for (let i = 0; i < 13; i++) {
      const h = Math.trunc(2 + r() * 7)
      b(x + i * 2, y - h, 8, h, '#fffaf0')
    }
    b(x - 5, y, 41, 2, '#fffaf0')
  }

  for (let i = 0; i < 222; i++) {
    const y = 34 + Math.floor(Math.sin(i * 0.09) * 4 + Math.cos(i * 0.19) * 2 + r() * 2)
    b(i, y, 1, 40, '#8dbdc0')
    b(i, y + 7, 1, 28, '#579993')
  }

  b(0, 65, 222, 19, '#a1c873')
  b(0, 74, 222, 10, '#dc7858')
  b(0, 76, 222, 1, '#ffe1ae')
  b(0, 81, 222, 1, '#ffe1ae')
  for (let i = 0; i < 60; i++) b(90 + r() * 130, 68 + r() * 6, 4, 1, '#e1dc7b')

  const roofPalette = [
    '#204768',
    '#275681',
    '#347cb6',
    '#3271a8',
    '#418dcb',
    '#4d97d4',
    '#1c5e95',
  ] as const

  function wing(x: number, y: number, n: number) {
    b(x, y, n, 66 - y, '#f9ebd0')
    b(x, y + 2, n, 3, '#647e9d')
    for (let j = 0; j < 3; j++) {
      const yy = y + 5 + j * 10
      for (let i = 2; i < n - 2; i += 7) {
        b(x + i, yy, 6, 7, '#325674')
        b(x + i, yy + 2, 4, 3, '#6ab2d3')
        b(x + i + 3, yy, 1, 6, '#d0e8e5')
      }
      b(x, yy + 5, n, 2, '#a7dbe4')
      b(x, yy + 7, n, 1, '#417797')
    }
    for (let i = 0; i < 7; i++) {
      b(x - 3 + i, y - i, n + 6 - 2 * i, 1, roofPalette[i]!)
    }
    for (let i = 0; i < n; i += 15) b(x + i, y + 3, 2, 65 - y, '#fffbdf')
  }

  wing(83, 33, 119)
  wing(134, 28, 34)

  for (let i = 0; i < 13; i++) {
    b(129 + i * 2, 29 - i, 45 - i * 4, 2, '#21527c')
    if (i < 9) b(133 + i * 2, 30 - i, 37 - i * 4, 2, '#fff5dd')
  }

  b(144, 35, 15, 31, '#97bfcd')
  b(146, 39, 11, 27, '#254973')
  b(151, 40, 1, 25, '#e8e2c8')
  for (let i = 0; i < 3; i++) b(144, 45 + i * 7, 15, 2, '#ffebcd')
  b(137, 33, 28, 4, '#255883')
  b(142, 34, 19, 1, '#f2cf8d')
  b(148, 25, 7, 7, '#334f70')
  b(149, 26, 5, 5, '#fff5e4')
  b(151, 26, 1, 3, '#875551')
  b(151, 28, 2, 1, '#875551')
  b(132, 65, 39, 2, '#e9d5ba')
  b(129, 67, 45, 1, '#748791')

  const foliage = ['#235b55', '#337963', '#67a353', '#a5c956'] as const
  function tree(x: number, y: number, d: number) {
    b(x - 1, y, 3, 69 - y, '#714e42')
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 26; i++) {
        const dx = (r() - 0.5) * d * 2
        const dy = (r() - 0.6) * d * 1.3
        b(
          x + dx,
          y + dy - j * 2,
          3 + Math.trunc(r() * 6),
          3 + Math.trunc(r() * 5),
          foliage[j]!,
        )
      }
    }
  }

  for (let x = 76; x < 212; x += 8) {
    if (x < 131 || x > 169) tree(x, 62, 4)
  }
  tree(97, 50, 10)
  tree(116, 55, 7)
  tree(197, 45, 12)
  tree(212, 39, 14)

  for (let i = 0; i < 5; i++) {
    const x = 162 + i * 7
    const y = 68 + Math.trunc(r() * 5)
    b(x, y - 5, 2, 6, '#272b4b')
    b(x - 1, y - 5, 4, 3, i % 2 ? '#f74c47' : '#fff5dc')
    b(x, y - 7, 2, 2, '#ffb884')
    b(x, y - 8, 2, 1, '#282747')
  }

  const birdsY = [9, 6, 11] as const
  for (const i of [0, 1, 2] as const) {
    const x = 126 + i * 8
    const y = birdsY[i]
    b(x, y, 2, 1, '#3b556c')
    b(x + 2, y + 1, 1, 1, '#3b556c')
    b(x + 3, y, 2, 1, '#3b556c')
  }

  const bunting = ['#e94d48', '#ffdb4e', '#fdfceb', '#358bd0'] as const
  for (let i = 0; i < 53; i++) {
    const y = Math.trunc(4 + 0.25 * i - 0.004 * i * i)
    b(169 + i, y, 1, 1, '#5d6c77')
    if (i % 8 < 6) {
      b(
        169 + i,
        y + 1,
        1,
        6 - Math.abs(3 - (i % 8)) * 2,
        bunting[Math.trunc(i / 8) % 4]!,
      )
    }
  }
}

onMounted(() => {
  if (canvasEl.value) drawCampus(canvasEl.value)
})
</script>

<template>
  <canvas :id="canvasId" ref="canvasEl" width="222" height="84" aria-hidden="true"></canvas>
</template>
