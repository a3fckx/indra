"""End-to-end check against a disposable Docker project on loopback port 4337."""
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = 'http://127.0.0.1:4337'
out = Path(__file__).resolve().parents[1] / '.indra'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width': 1170, 'height': 820})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    def button(label):
        return page.get_by_role('button', name=label, exact=True)
    def snap(name):
        page.wait_for_timeout(250)
        page.screenshot(path=str(out / ('sources-' + name + '.png')))
    def data():
        result = page.request.post(url + '/graphql', data={'query':
            '{sourceLibrary turns {state error report version plan{metric}}}'}).json()
        assert 'errors' not in result, result.get('errors')
        return result['data']
    def report():
        for _ in range(250):
            jobs = data()['turns']
            if jobs and jobs[-1]['state'] in ('COMPLETE', 'FAILED'):
                break
            page.wait_for_timeout(500)
        job = jobs[-1]
        assert job['state']=='COMPLETE' and not job['plan'], (job['state'],job['error'])
        children = job['report']['delegation']['children']
        print(job['version'],[(c['agent'],c['selected']) for c in children],flush=True)
        assert len({c['session'] for c in children}) == len(children)
        return children

    page.goto(url)
    assert data()['turns']==[] and not data()['sourceLibrary']['sources']
    field=page.get_by_label('Message Indra')
    field.fill('What did ORX reproduce for R2?')
    field.press('Enter')
    page.locator('.dk-user').filter(has_text='What did ORX').wait_for()
    assert {c['agent'] for c in report()} == {'orx','evidence'}
    citations = page.locator('.dk-citations')
    citations.first.locator('button').filter(has_text='ORX').click()
    expect(citations.first.locator('blockquote')).to_contain_text('matched')
    snap('paper')
    button('Night theme').click()
    button('Project sources').click()
    page.get_by_text('Add a source', exact=True).click()
    page.get_by_label('Source title').fill('Survey 17')
    page.get_by_label('Source text').fill('Station Fenwick recorded a cobalt anomaly in July.')
    button('Save to project').click()
    expect(page.get_by_label('Search scope')).to_have_value(re.compile('source-.+'))
    for i, q in enumerate(['Which station recorded a cobalt anomaly?', 'Which month was the cobalt anomaly?']):
        if i:
            button('Project sources').click()
        page.get_by_label('Search sources').fill(q)
        button('Search').click()
        expect(page.locator('.dk-sources section')).to_contain_text('Fenwick')
        if not i:
            snap('night')
            page.set_viewport_size({'width':375,'height':760})
            snap('mobile')
            assert page.locator('.dk-sources').evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        button('Ask Indra with citations').click()
        expect(citations).to_have_count(i+2,timeout=126000)
        assert report()[0]['agent']=='librarian'
        citations.last.locator('button').first.click()
        citations.last.get_by_role('button',name='Useful').click()
        expect(citations.last.get_by_role('button',name='Useful')).to_have_attribute('aria-pressed','true')
    assert any(r['word']=='cobalt' for r in data()['sourceLibrary']['rules'])
    page.reload()
    expect(citations).to_have_count(3)
    snap('saved')
    assert not errors, errors
    print('Saved and reloaded three native reviews, including a learned ranking rule.')
    browser.close()
