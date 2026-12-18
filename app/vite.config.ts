import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import data from './src/data/scorecard.json'
import { catalogJson, HEAD_MARK, headTags, llmsTxt, nightsJson, todayMd, type AeoData } from './src/aeo'

// AI 검색·답변 엔진이 자바스크립트 없이 읽는 글(12/18): head 설명·JSON-LD, dist/today.md·llms.txt
function aeo(): Plugin {
  const d = data as unknown as AeoData
  return {
    name: 'golmok-aeo',
    transformIndexHtml(html) {
      if (!html.includes(HEAD_MARK)) throw new Error('index.html에 aeo 자리표가 없음')
      return html.replace(HEAD_MARK, headTags(d))
    },
    generateBundle() {
      for (const kind of ['baseline', 'forecast'] as const) {
        this.emitFile({ type: 'asset', fileName: kind + '.json', source: catalogJson(data, kind) })
      }
      this.emitFile({ type: 'asset', fileName: 'today.md', source: todayMd(d) })
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llmsTxt(d) })
      this.emitFile({ type: 'asset', fileName: 'nights.json', source: nightsJson(d) })
    },
  }
}

export default defineConfig({
  plugins: [aeo(), viteSingleFile()],
  build: { outDir: '../dist', emptyOutDir: true, modulePreload: false },
})
