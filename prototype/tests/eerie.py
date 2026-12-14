"""Run against a disposable Docker app, with the public pilot configured."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = 'http://127.0.0.1:4337'
out = Path(__file__).resolve().parents[1] / '.indra'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width':1220,'height':895})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    def button(name):
        return page.get_by_role('button', name=name, exact=True)
    def snap(name):
        page.wait_for_timeout(250)
        page.screenshot(path=str(out / ('eerie-' + name + '.png')))
    def turns():
        return page.request.post(base+'/graphql',data={'query':'{turns {id state error report version}}'}).json()['data']['turns']
    def run(action):
        before = len(turns())
        action()
        page.wait_for_url('**/#desk/chat', timeout=6000)
        for _ in range(260):
            data = turns()
            if len(data)>before and data[-1]['state'] in ('FAILED','COMPLETE'):
                break
            page.wait_for_timeout(500)
        j=data[-1]
        assert len(data)==before+1 and j['state']=='COMPLETE', (j['state'],j['error'])
        print(j['version'], [h['id'] for h in j['report']['citations']],flush=True)
        return j['report']

    page.goto(base)
    button('Datasets').click()
    snap('commons')
    def ask(q):
        button('Chat').click()
        field=page.get_by_label('Message Indra')
        field.fill(q)
        field.press('Enter')
    report=run(lambda:ask('Compare EERIE for the full period'))
    assert report['delegation']['checks'][0]['months']==192
    figure=page.locator('.dk-series').last
    figure.scroll_into_view_if_needed()
    slider=figure.get_by_role('slider')
    slider.press('Home')
    expect(slider).to_have_attribute('aria-valuenow','0')
    snap('paper')
    button('Night theme').click()
    page.set_viewport_size({'width':390,'height':840})
    figure.scroll_into_view_if_needed()
    snap('night')
    assert page.locator('.dk-scroll').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    figure.get_by_role('button').click()
    expect(page.get_by_label('Message Indra')).to_have_value('EERIE · 2015-02')
    report=run(lambda:page.get_by_label('Message Indra').press('Enter'))
    assert len(report['citations'])==2 and all('2015-02' in c['quote'] for c in report['citations'])
    page.set_viewport_size({'width':1220,'height':895})
    button('Datasets').click()
    report=run(lambda:ask('Find EERIE ocean datasets for SST'))
    assert 'sst_50year' in report['citations'][0]['id']
    report=run(lambda:ask('What did ORX reproduce for R2?'))
    assert report['delegation']['checks'][0]['matched']==64
    assert not errors,errors
    browser.close()
