"""对照 DSH Context 的发布说明和实际提交，生成可复核的本地移植清单。"""
import hashlib
import html
import json
import re
import subprocess
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'dist/dsh-upstream'
PLUGIN = ROOT / 'plugins/context-lens'
REPORT = ROOT / 'docs/feature-parity.md'
REPO = 'bowenliang123/dsh-context'
URL = 'https://github.com/' + REPO
RULES = json.loads((ROOT / 'scripts/parity.json').read_text('utf8'))
BASE = RULES['baseline']


def run(*args, cwd=ROOT):
    return subprocess.check_output(args, cwd=cwd, encoding='utf8', errors='replace').strip()


def git(*args):
    return run('git', *args, cwd=CACHE)


def releases():
    # 独立查询发布事件，避免漏掉先合入主分支、之后才发布的版本。
    result = []
    page = 1
    while True:
        batch = json.loads(run('gh', 'api', f'repos/{REPO}/releases?per_page=100&page={page}'))
        for item in batch:
            if not item['draft'] and item['published_at'] > RULES['published']:
                result.append(item)
        if len(batch) < 100:
            break
        page += 1
    return sorted(result, key=lambda r: r['published_at'])


def notes(body):
    # 保留功能和修复标题；安装表格、截图及贡献者名单不进入建议。
    skip = False
    has_summary = False
    for raw in (body or '').splitlines():
        if raw.startswith('#'):
            skip = bool(re.search(r'install|安装|contributors|致谢|checksums|下载', raw, re.I))
        elif not skip and re.match(r'^[-*] +', raw):
            title = re.split(r'\s+\(\[|\s+https?://', raw[2:])[0].replace('**', '').strip()
            if not title or re.match(r'^(style|format|chore|docs|test)(\(|:)', title, re.I):
                continue
            if re.match(r'^(feat|fix|perf|refactor)(\(|:)', title, re.I):
                if has_summary:
                    continue
            else:
                has_summary = True
            yield title


def local_files(paths):
    targets = set()
    for name in paths:
        for pattern, files in [
            ('stats|strip|tokensequence|turnticks|timing', ['stats.js', 'stats.css', 'stats.mjs']),
            ('browser|prompt|contextview', ['browser.js', 'browser.css', 'context.mjs']),
            ('timeline|overview|panelbrief', ['timeline.js', 'analyze.mjs']),
            ('activity|fileops|command', ['activity.js', 'activity.mjs']),
            ('agent|fleet|network', ['network.js', 'network.mjs']),
            ('fold|usage|session', ['analyze.mjs', 'service.mjs']),
            ('skill|toolcall', ['calls.mjs', 'panel.js']),
        ]:
            if re.search(pattern, name, re.I):
                targets.update(files)
    return sorted(targets)


def code(text):
    return '<code>' + html.escape(text.replace('\n', ' ')) + '</code>'


def collect():
    if not (CACHE / '.git').exists():
        CACHE.parent.mkdir(exist_ok=True)
        run('git', 'clone', '--filter=blob:none', '--no-checkout', '--single-branch',
            URL + '.git', str(CACHE))
    if git('remote', 'get-url', 'origin') != URL + '.git':
        raise SystemExit('上游缓存地址不匹配，请检查 dist/dsh-upstream。')
    git('fetch', '--no-tags', 'origin', 'main')
    head = git('rev-parse', 'origin/main')
    git('merge-base', '--is-ancestor', BASE, head)
    published = releases()
    tips = [head]
    for item in published:
        tag = item['tag_name']
        ref = 'refs/tags/' + tag
        git('check-ref-format', ref)
        git('fetch', '--no-tags', 'origin', ref)
        tips.append(git('rev-parse', 'FETCH_HEAD^{commit}'))
    # 主线和各 Release 的可达提交取并集，避免同一 SHA 被重复列出。
    commits = git('rev-list', '--reverse', '--topo-order', *tips, '--not', BASE).splitlines()
    return head, published, commits


def review_of(sha):
    review = RULES['reviews'].get(sha)
    if review:
        for name in review['files']:
            path = PLUGIN / name
            digest = hashlib.sha256(path.read_text('utf8').encode()).hexdigest() if path.exists() else None
            if not digest or digest != RULES['reviewed_files'].get(name):
                return dict(review, status='待复核 · 本地实现已变动',
                            evidence='下列结论基于旧版代码。' + review['evidence'])
        return review


def classify(sha):
    subject = git('show', '-s', '--format=%s', sha)
    paths = git('diff', '--name-only', sha + '^', sha).splitlines()
    if not git('diff', '--ignore-space-at-eol', '--ignore-blank-lines', '--stat', sha + '^', sha):
        return '仅空白变更'
    if paths and all(name.endswith('.css') for name in paths):
        # 允许跨行折叠，但保留后代选择器中的空格。新增和删除文件需人工核对。
        def css_at(ref, name):
            return ' '.join(git('show', f'{ref}:{name}').split())

        modified = git('diff', '--name-only', '--diff-filter=M', sha + '^', sha).splitlines()
        if modified == paths and all(css_at(sha + '^', name) == css_at(sha, name) for name in paths):
            return '仅样式表排版重排'
    if paths == ['data/recoms.json']:
        return '仅推广文案'
    if all(p.startswith(('docs/', 'tests/', '.github/')) or p.endswith('.md') for p in paths):
        return '仅文档、测试或 CI'
    if re.match(r'^chore\(release\):', subject) and set(paths) <= {'package.json', 'package-lock.json', 'docs/compatibility.md'}:
        return '仅版本号'
    if len(git('show', '-s', '--format=%P', sha).split()) > 1:
        # 合并时独立解决的冲突仍需检查。
        if not git('show', '--remerge-diff', '--format=', '--stat', sha):
            return '合并记录，已追踪分支提交'
    files = local_files(paths)
    message = git('show', '-s', '--format=%b', sha).split('\n\n')[0]
    kind = '功能' if subject.startswith('feat') else '修复' if subject.startswith('fix') else '变更'
    return dict(title=code(subject), status='待核对 · ' + kind, files=files,
                evidence=code(message[:400] or '无提交正文') + '。涉及 ' + code('、'.join(paths[:5])),
                plan='核对提交差异与下方候选模块，确认本地是否已有同等行为。' if files else '未匹配本地模块，先核对是否依赖 DSH 宿主。',
                accept='从上游测试或复现步骤提取验收条件，记录本机验证结果。')


def main():
    head, published, commits = collect()
    local = run('git', 'rev-parse', 'HEAD')
    version = json.loads((PLUGIN / '.codex-plugin/plugin.json').read_text('utf8'))['version']
    groups, ignored = {}, []
    pending = 0
    for sha in dict.fromkeys([*commits, *RULES['reviews']]):
        result = review_of(sha) or classify(sha)
        if isinstance(result, str):
            ignored.append(f'- [{sha[:7]}]({URL}/commit/{sha}) · {result}')
        elif result['status'] not in ('无需移植', '已对齐'):
            # 复核内容完全相同时合并展示，仍按 SHA 独立追踪。
            key = json.dumps(result, sort_keys=True, ensure_ascii=False)
            if key not in groups:
                groups[key] = (result, [])
            groups[key][1].append(sha)
            pending += 1
    items = sorted(groups.values(), key=lambda pair: pair[0]['status'])
    archive = f'https://github.com/Narcissu-s1/codex-context-viewer/blob/{RULES["archive"]}'
    upstream = f'[DSH Context {head[:7]}]({URL}/commit/{head})'
    if head != BASE:
        upstream = f'[DSH Context {BASE[:7]} 至 {head[:7]}]({URL}/compare/{BASE}...{head})'
    output = [
        '# DSH Context 功能对齐清单', '',
        f'对照 Codex Context viewer v{version}（`{local[:7]}`）与 {upstream}。',
        '', f'新增发布 **{len(published)}** 个，新增提交 **{len(commits)}** 条，过滤 **{len(ignored)}** 条。'
            f'待处理 **{len(items)}** 项，涉及 **{pending}** 条提交。',
        '', f'[历史清单（{RULES["archive"]}）]({archive}/docs/feature-parity.md) · [历史判断和文件指纹]({archive}/scripts/parity.json)',
        '', '## 发布记录', ''
    ]
    if not published:
        output.append(f'基线 [{RULES["release"]}]({URL}/releases/tag/{RULES["release"]}) 之后没有新 Release。')
    for item in published:
        tag = item['tag_name']
        channel = '预发布' if item['prerelease'] else '正式版'
        output.append(f'### [{code(tag)}]({URL}/releases/tag/{quote(tag, safe="")}) · {channel} · {item["published_at"][:10]}')
        output.append('')
        output.extend(['- ' + code(title) for title in dict.fromkeys(notes(item['body']))] or ['请查看原始发布说明。'])
        output.append('')
    output.extend(['', '## 待处理事项', ''])
    if not items:
        output.append('没有需要核对的代码变更。')
    for row, shas in items:
        source = f'https://github.com/Narcissu-s1/codex-context-viewer/blob/{local}/plugins/context-lens'
        files = '、'.join(f'[{name}]({source}/{name})' for name in row['files'])
        links = '、'.join(f'[{sha[:7]}]({URL}/commit/{sha})' for sha in shas)
        output.extend([f'### {row["status"]} · {row["title"]}', '',
                       f'- **上游提交**　{links}',
                       f'- **本地位置**　{files or "待定位"}',
                       '- **依据**　' + row['evidence'], '- **建议**　' + row['plan'],
                       '- [ ] **验收或复核**　' + row['accept'], ''])
    if ignored:
        output.extend(['## 过滤记录', '', *ignored, ''])
    if any(row['status'].startswith('待核对') for row, _ in items):
        output.append('待核对项的本地位置由路径匹配推测，需读差异后再做移植判断。')
    tmp = REPORT.with_suffix('.md.tmp')
    tmp.write_text('\n'.join(output).rstrip() + '\n', encoding='utf8', newline='\n')
    tmp.replace(REPORT)
    print(output[4])


if __name__ == '__main__':
    main()
