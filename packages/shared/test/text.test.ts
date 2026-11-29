import assert from 'node:assert/strict'

import { describe, it } from 'node:test'
import { chapterSlug, countWords, normalizeSearch, parseChapterSlug, slugify, splitParagraphs, stripDiacritics } from '../src/text.ts'

describe('text helpers', () => {
    it('strips Vietnamese diacritics including đ', () => {
        assert.equal(stripDiacritics('Đạo Hữu Độc Tôn'), 'Dao Huu Doc Ton')
        assert.equal(normalizeSearch('  Kiếm   ĐẠO '), 'kiem dao')
    })

    it('slugifies titles', () => {
        assert.equal(slugify('Ngọn Đèn Hương Hỏa!'), 'ngon-den-huong-hoa')
        assert.equal(slugify('  --The Alpha\'s Bride--  '), 'the-alpha-s-bride')
        assert.equal(slugify('x'.repeat(200)).length, 120)
    })

    it('counts words and splits paragraphs on blank lines', () => {
        assert.equal(countWords('  một hai\nba  '), 3)
        assert.equal(countWords('   '), 0)
        assert.deepEqual(splitParagraphs('A\r\nline\r\n\r\nB\n \n\nC'), ['A line', 'B', 'C'])
    })

    it('round-trips chapter slugs', () => {
        assert.equal(chapterSlug('chuong-', 12), 'chuong-12')
        assert.equal(parseChapterSlug('chuong-', 'chuong-12'), 12)
        assert.equal(parseChapterSlug('chapter-', 'chapter-0'), null)
        assert.equal(parseChapterSlug('chapter-', 'chuong-3'), null)
    })
})
