"""Check agent-authored suggestions in an isolated app on port 4337."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base='http://127.0.0.1:4337'
out=Path(__file__).resolve().parents[1]/'.indra'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    page=browser.new_page(viewport={'width':1290,'height':870})
    page.set_default_timeout(8000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    def button(name):
        return page.get_by_role('button',name=name,exact=True)
    def snap(name):
        page.wait_for_timeout(280)
        page.screenshot(path=str(out/('space-'+name+'.png')))
    def data():
        return page.request.post(base+'/graphql',data={'query':'{actionSets turns {state} threads {messages {text}}}'}).json()['data']
    page.goto(base)
    button('Spaces').click()
    expect(page.get_by_role('dialog',name='Spaces')).to_be_visible()
    button('Close spaces').click()
    for view in ['Plugins','Environment','Datasets']:
        button(view).click()
        page.get_by_role('heading',name=view,exact=True).wait_for()
        assert 'ORX' not in page.locator('body').inner_text()
        snap(view)
    page.get_by_label('Search datasets').fill('icon-esm-er ocean sst')
    page.locator('summary').filter(has_text='sst_50year').first.wait_for()
    button('Chat').click()
    suggestions=page.locator('.dk-suggestions button')
    suggestions.first.wait_for(timeout=105000)
    state=data()
    generated=state['actionSets'][0]
    assert generated['session'] and generated['questions']==suggestions.all_text_contents()
    assert 'ORX' not in page.locator('body').inner_text()
    snap('paper')
    button('Night theme').click()
    page.set_viewport_size({'width':390,'height':825})
    snap('night')
    for cls in ['.dk-scroll','.dk-header']:
        assert page.locator(cls).evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    suggestions.first.click()
    page.locator('.dk-citations').first.wait_for(timeout=125000)
    after=data()
    assert after['threads'][0]['messages'][-2]['text']==generated['questions'][0]
    assert after['turns'][-1]['state']=='COMPLETE'
    assert not errors,errors
    print('Verified generated actions',generated['version'],generated['questions'])
    browser.close()
