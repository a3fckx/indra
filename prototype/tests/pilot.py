"""Exercise a disposable Docker workspace. This test creates local turns and pauses a peer."""
from playwright.sync_api import sync_playwright
import json, time, urllib.request, http.client

origin = 'http://127.0.0.1:4337'
def state():
    query = '{federation runtime{ready} turns {id state peerJobs role evidence error} threads {id messages {text actor}}}'
    req = urllib.request.Request(origin + '/graphql', data=json.dumps({'query':query}).encode(),headers={'Content-Type':'application/json'})
    return json.load(urllib.request.urlopen(req))['data']

def eventually(test, seconds=20):
    until = time.monotonic() + seconds
    while time.monotonic() < until:
        try:
            if test(state()):
                return
        except (urllib.error.URLError, http.client.RemoteDisconnected, ConnectionResetError):
            pass
        time.sleep(.35)
    raise RuntimeError('Timed out waiting for pilot. ' + str(state()['turns']))

eventually(lambda s: s['runtime']['ready'] and len([j for j in s['federation']['jobs'] if j['state']=='VERIFIED'])>=2)
assert not state()['turns'], 'Expected empty temporary service'
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    p = browser.new_page(viewport={'width':1370,'height':910})
    errors=[]
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_timeout(5000)
    def btn(name): return p.get_by_role('button', name=name, exact=True)
    def visit(route):
        p.goto(origin + '/#' + route)
        p.wait_for_selector('main')
    visit('everything')
    p.get_by_label('Message Indra').fill('Review R2. Did the smaller grid preserve the hot area?')
    btn('Send message').click()
    eventually(lambda s: s['turns'] and s['turns'][0]['state'] in ('RUNNING','COMPLETE','FAILED'))
    print('Auto started',state()['turns'][0])
    btn('Explore graph').click()
    p.get_by_label('Inspect day').press('End')
    assert p.get_by_label('Inspect day').input_value()=='63'
    btn('Error').click()
    assert 'Dashed' in p.locator('.key-line').inner_text()
    p.locator('.branches a').click()
    assert p.locator('#proof-R2').get_attribute('open') is not None
    btn('Branch test').click()
    assert 'Branch from H2' in p.get_by_role('dialog').inner_text()
    p.keyboard.press('Escape')
    visit('network')
    btn('Pause delta').click()
    btn('Resume delta').wait_for()
    visit('network/delta')
    assert btn('Check R2 again').is_disabled()
    visit('network')
    btn('Resume delta').click()
    eventually(lambda s: all(peer['connected'] for peer in s['federation']['peers']))
    visit('network/cedar')
    btn('R1').click()
    btn('Check R1 again').click()
    eventually(lambda s: any(j['org']=='cedar' and j['runId']=='R1' and j['state']=='VERIFIED' for j in s['federation']['jobs']))
    print('graph, branch, pause, resume and Python replay passed')
    visit('thread/I1')
    p.locator('.chat-side').get_by_text('Artifacts',exact=True).click()
    btn('Open notebook').wait_for()
    p.locator('.chat-side').get_by_text('People',exact=True).click()
    btn('Organisation access').wait_for()
    p.locator('.chat-side').get_by_text('Terminal',exact=True).click()
    p.locator('.chat-side .terminal').wait_for()
    eventually(lambda s: s['turns'][0]['state']=='COMPLETE',120)
    s=state()
    assert s['turns'][0]['role']=='reviewer' and len(s['turns'][0]['peerJobs'])==2
    reply=s['threads'][0]['messages'][-1]
    assert reply['actor']=='Indra' and reply['text']
    print('Local agent',reply['text'][:350])
    visit('tasks')
    p.locator('.work-line[data-id="review"] .work-row').click()
    p.wait_for_url('**/#thread/I1')
    eventually(lambda s: len(s['turns']) == 2 and s['turns'][-1]['state'] == 'COMPLETE',120)
    assert state()['turns'][-1]['role']=='reviewer'
    assert p.locator('article.plan-card[data-id="R3"]').is_visible()
    print('One-click review used the same thread and left compute pending')
    assert not errors, errors
    browser.close()
