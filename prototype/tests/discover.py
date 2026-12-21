"""Check the built Discover UI with Playwright. Pass a local workspace URL to test a running instance."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from contextlib import ExitStack
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
import os, sys, subprocess, socket

root=Path(__file__).resolve().parents[1]
with ExitStack() as stack:
    tmp=Path(stack.enter_context(TemporaryDirectory()))
    if len(sys.argv)>1:
        base=sys.argv[1]
    else:
        with socket.socket() as s:
            s.bind(('127.0.0.1',0))
            port=s.getsockname()[1]
        proc=subprocess.Popen(['node','service/server.mjs'],cwd=root,stdout=subprocess.PIPE,text=True,
            env={**os.environ,'INDRA_STORE':str(tmp/'test.json'),'PORT':str(port)})
        stack.callback(proc.wait)
        stack.callback(proc.terminate)
        assert 'listening' in proc.stdout.readline()
        base=f'http://127.0.0.1:{port}'
    w=stack.enter_context(sync_playwright())
    browser=w.chromium.launch(executable_path=next((Path.home()/'Library/Caches/ms-playwright').glob('chromium_headless_shell-*/**/chrome-headless-shell'),None))
    page=browser.new_page(viewport={'width':1300,'height':990})
    errors=[]
    page.on('pageerror',lambda e:(print(e),errors.append(str(e))))
    page.on('console',lambda msg:errors.append(msg.text) if 'Content Security Policy' in msg.text else None)
    page.set_default_timeout(6000)
    def snap(name):
        page.wait_for_timeout(300)
        page.wait_for_function("document.fonts.status==='loaded'")
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if os.getenv('INDRA_DISCOVER_SCREENSHOTS'):
            page.screenshot(path=str(Path(os.environ['INDRA_DISCOVER_SCREENSHOTS'])/(name+'.png')), full_page=True)
    def click(sel):page.locator(sel).first.click()
    page.goto(base+'/discover.html?project=pilot')
    page.locator('.card').first.wait_for()
    assert page.inner_text('#workspace')=='Workspace'
    assert 'project=pilot' in page.get_attribute('#workspace','href')
    import json
    info=json.loads(page.text_content('#session'))
    assert info['project']=='pilot' and info['name'] in page.text_content('.hero')
    feature=page.locator('.freva-feature')
    assert 'Try ERA5' in feature.inner_text()
    def project_link(path):
        return feature.locator(f'a[href$="#desk/{path}"]').get_attribute('href')
    assert 'project=pilot' in project_link('datasets/freva/era5')
    click('.freva-feature summary')
    assert 'Earth Science' in feature.inner_text()
    assert 'project=pilot' in project_link('plugins')
    assert 'project=pilot' in project_link('datasets/copernicus')
    click('.freva-feature summary')
    assert page.locator('.comparison-row strong').all_text_contents()==['15','19','4']
    click('.comparison summary')
    assert 'test changed > 1% where gap <= 1pp' in page.inner_text('.comparison pre')
    click('.comparison summary')
    snap('gallery')
    page.fill('#search-project','ssp245')
    assert page.locator('.card').count()==1
    page.fill('#search-project','')
    click('[data-id=mean]')
    page.locator('#pixel').wait_for()
    assert '82 of 768' in page.inner_text('#pixel')
    click('#world')
    page.fill('#lat','12.9716')
    page.fill('#lon','77.5946')
    click('#coordinates button[type=submit]')
    with page.expect_download() as result:
        click('#cell-export')
    result.value.save_as(tmp/'series.csv')
    import csv
    series=list(csv.DictReader((tmp/'series.csv').read_text().splitlines()))
    assert len(series)==64 and series[0]['latitude_deg_north']=='12.9716'
    assert series[-1]['date']=='2020-08-20' and series[-1]['nside']=='8'
    assert 'Cell' in page.inner_text('#pixel')
    page.select_option('#resolution','12')
    assert '0 of 12' in page.inner_text('#pixel')
    page.select_option('#resolution','768')
    click('#call0')
    click('#standout')
    assert page.input_value('#lat')=='12.9716'
    page.evaluate('window.scrollTo(0,0)')
    snap('field')
    click('#shareBtn')
    assert 'Sign in' not in page.inner_text('#share')
    with page.expect_download() as result:
        click('#copy')
    result.value.save_as(tmp/'test.html')
    shared=browser.new_page()
    shared.goto((tmp/'test.html').as_uri())
    shared.locator('#pixel').wait_for()
    assert '2020-08-17' in shared.inner_text('#values')
    assert 'project=pilot' not in (tmp/'test.html').read_text()
    assert info['storageId'] not in (tmp/'test.html').read_text()
    assert shared.text_content('#session')=='null'
    assert shared.input_value('#lat')==''
    shared.close()
    click('#close')
    click('#data')
    assert 'Try ERA5' in feature.inner_text()
    page.select_option('#catalog-family','icon-esm-er')
    page.select_option('#catalog-scenario','SSP245')
    page.select_option('#catalog-component','atmos')
    page.select_option('#catalog-period','Monthly')
    assert page.locator('#results a[href="#forecast"]').count()==2
    page.fill('#catalog-q','r3i1p1f1')
    assert page.locator('#results a[href="#forecast"]').count()==1
    snap('catalog')
    target=page.locator('#results a[href*="desk/datasets/"]').first.get_attribute('href')
    assert 'project=pilot' in target
    dataset=browser.new_page()
    dataset.goto(target)
    dataset.get_by_role('button',name='Pin for this project').first.wait_for(timeout=8000)
    assert 'r3i1p1f1' in dataset.locator('details[open]').last.inner_text()
    dataset.close()
    click('#clear')
    assert '955 indexed' in page.inner_text('#total')
    click('#next-page')
    assert '13–24' in page.inner_text('#total')
    click('#communities')
    page.locator('#join-climate').wait_for()
    assert not page.locator('#load-buzz').count()
    click('#discover')
    assert '2020-08-17' in page.inner_text('#values')
    page.set_viewport_size({'width':390,'height':844})
    click('#theme')
    snap('night')
    click('#data')
    snap('mobile-datasets')
    page.set_viewport_size({'width':1300,'height':990})
    page.goto(base+'/discover.html?project=pilot&study=grid')
    page.locator('#shareBtn').wait_for()
    assert page.url.endswith('?project=pilot#grid')
    assert page.locator('html').get_attribute('data-theme')=='night'
    click('a[href*="desk/notebook/discover/icon"]')
    page.locator('.dk-study').wait_for()
    assert 'project=pilot' in page.url
    assert 'coarsest grid' in page.inner_text('.dk-study h2')
    assert page.get_by_role('button',name='Discover climate studies').count()==1
    page.goto(base+'/?project=pilot#desk/chat/new')
    page.locator('.dk-welcome').wait_for()
    snap('welcome-night')
    with page.expect_popup() as opened:
        page.get_by_role('button',name='Explore climate examples').click()
    study=opened.value
    study.locator('.card').first.wait_for()
    assert 'project=pilot' in study.url
    study.close()
    page.get_by_role('button',name='Your profile',exact=True).click()
    page.get_by_role('button',name='Save profile').wait_for()
    assert not page.get_by_role('button',name='Sign out',exact=True).count()
    if len(sys.argv)==1:
        page.reload()
        page.get_by_role('button',name='Find my next question').click()
        page.locator('.dk-agenda select').select_option('diagnostic')
        page.get_by_text('1 choice',exact=True).wait_for()
        click('.dk-agenda summary')
        page.get_by_label('Check a log',exact=True).set_input_files(dict(name='prior.log',mimeType='text/plain',buffer=b'private note\nNaN in step 3'))
        page.get_by_text('Which fields first contain',exact=False).wait_for()
        page.get_by_role('button',name='More like this',exact=True).first.click()
        page.get_by_text('2 choices',exact=True).wait_for()
        page.reload()
        page.get_by_role('button',name='Undo More like this',exact=True).first.wait_for()
        page.get_by_role('button',name='Remove log',exact=True).click()
        page.get_by_text('1 choice',exact=True).wait_for()
        assert not page.get_by_text('Which fields first contain',exact=False).count()
        assert b'private note' not in (tmp/'test.json').read_bytes()
        # Review a step on a temporary study without sending data to a provider.
        page.goto(base+'/?project=pilot#desk/notebook/discover/dsl')
        page.get_by_role('button',name='Run locally',exact=True).click()
        page.get_by_text('Explain this result with equations and papers',exact=True).click()
        page.locator('.dk-map-steps').wait_for()
        assert page.locator('.dk-overlap meter').count()==2
        page.get_by_text('Neighborhood verification · Inspect the connection',exact=True).click()
        review=page.locator('.dk-map details[open] .dk-shelf').first
        assert review.locator('select').nth(1).input_value()=='gap'
        review.locator('select').first.select_option('challenges')
        review.locator('input').fill('Abstract')
        review.locator('textarea').fill('Check the scale of the comparison.')
        review.get_by_role('button',name='Save assessment').click()
        page.get_by_text('Check the scale of the comparison.',exact=True).first.wait_for()
        with page.expect_download() as result:
            page.get_by_role('button',name='Download evidence map').click()
        result.value.save_as(tmp/'map.json')
        record=json.loads((tmp/'map.json').read_text())
        assert record['reviews'][0]['operation']=='area_gap'
        assert len(record['references'][0]['rows'])==32
        # The nudge stays in the original thread. Tapping it must not send a turn.
        page.get_by_role('button',name='Source chat',exact=True).click()
        nudge=page.locator('.dk-nudge')
        nudge.wait_for()
        original=page.url
        prompt=nudge.locator('.dk-stack-question').inner_text().strip()
        assert 'spatial disagreement' in prompt and '6 selected and 26 excluded' in prompt
        snap('nudge-night')
        page.evaluate("document.documentElement.dataset.theme='paper'")
        snap('nudge-paper')
        page.set_viewport_size({'width':390,'height':844})
        page.reload()
        nudge.wait_for()
        snap('nudge-mobile')
        assert nudge.bounding_box()['y'] + nudge.bounding_box()['height'] <= page.get_by_label('Message Indra',exact=True).bounding_box()['y']
        nudge.locator('.dk-stack-question').click()
        assert page.get_by_label('Message Indra',exact=True).input_value()==prompt
        page.set_viewport_size({'width':1300,'height':990})
        page.get_by_role('button',name='New chat',exact=True).first.click()
        assert page.locator('.dk-stack-question').first.inner_text().strip()==prompt
        page.goto(original)
        page.reload()
        page.get_by_role('button',name='Dismiss next question').click()
        page.reload()
        page.get_by_label('Message Indra',exact=True).wait_for()
        assert not nudge.count()
        # Render the hosted profile control on the isolated fixture only.
        def hosted_profile(route):
            response=route.fetch()
            route.fulfill(response=response,json={**response.json(),'browserSession':True})
        page.route('**/directory?project=pilot',hosted_profile)
        page.reload()
        page.get_by_role('button',name='Your profile',exact=True).click()
        page.get_by_role('button',name='Sign out',exact=True).wait_for()
        assert 'all apps in this Cloudflare Access account' in page.inner_text('dialog[open]')
        page.unroute('**/directory?project=pilot',hosted_profile)
    static=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=root/'dist-preview'))
    Thread(target=static.serve_forever,daemon=True).start()
    stack.callback(static.server_close)
    stack.callback(static.shutdown)
    public=f'http://127.0.0.1:{static.server_port}/'
    page.goto(public)
    page.locator('#communities').wait_for()
    assert page.url.endswith('discover.html')
    assert page.inner_text('#workspace').startswith('Sign in')
    assert page.text_content('#session')=='null'
    snap('public-gallery')
    click('[data-id=forecast]')
    page.locator('#shareBtn').wait_for()
    assert page.get_attribute('#workspace','href')=='https://indra.phi9.space/app/discover.html?study=forecast'
    click('#shareBtn')
    assert 'Sign in to Indra' in page.inner_text('#share')
    click('#close')
    click('#communities')
    page.locator('#join-climate').wait_for()
    assert not page.locator('#load-buzz').count()
    page.goto(public+'#desk/notebook')
    page.locator('.desk').wait_for()
    assert page.get_by_role('link',name='Sign in to Indra').count()==1
    page.set_viewport_size({'width':375,'height':812})
    page.goto((root/'dist'/'invite.html').as_uri())
    assert 'invitation' in page.inner_text('h1')
    assert page.locator('a[href="/cdn-cgi/access/logout"]').count()==1
    snap('invite')
    page.goto((root/'dist'/'signup.html').as_uri())
    assert page.get_by_role('button',name='Create my demo',exact=False).count()==1
    snap('signup')
    page.goto((root/'dist'/'discover-public.html').as_uri())
    page.locator('.join-demo a').wait_for()
    assert page.get_attribute('.join-demo a','href')=='https://indra.phi9.space/app/'
    snap('public-mobile')
    click('#theme')
    snap('public-night')
    page.goto((root/'dist'/'choose-project.html').as_uri())
    assert page.get_by_role('link', name='Open my workspace').count()==1
    assert not errors,errors
    print('Discover checks passed')
