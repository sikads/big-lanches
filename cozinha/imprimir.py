#!/usr/bin/env python3
"""Agente opcional de impressão local para Linux/CUPS (Python 3, sem bibliotecas extras).
O painel confirma um pedido; este programa reserva a comanda, envia ao CUPS e confirma a fila.
O estado 'printed' significa que o CUPS aceitou o trabalho, não detecção física do papel.
"""
import os, sys, json, time, urllib.request, urllib.error, urllib.parse, subprocess
from datetime import datetime
from zoneinfo import ZoneInfo
from getpass import getpass
from textwrap import wrap

URL=os.environ.get("BIG_LANCHES_URL","").strip().rstrip("/")
KEY=os.environ.get("BIG_LANCHES_PRINT_KEY","").strip()
PRINTER=os.environ.get("BIG_LANCHES_PRINTER","").strip()
WIDTH=int(os.environ.get("BIG_LANCHES_WIDTH","42"))
if WIDTH not in (32,42,48):
    raise SystemExit("Use BIG_LANCHES_WIDTH=32, 42 ou 48.")
if not URL: URL=input("Endereço HTTPS do site Big Lanches: ").strip().rstrip("/")
if not KEY: KEY=getpass("Chave PRINT_AGENT_KEY: ").strip()
if not PRINTER: PRINTER=input("Nome da impressora no CUPS (lpstat -p): ").strip()
url=urllib.parse.urlparse(URL)
if url.scheme!="https" or not url.hostname or url.username or url.password or url.query or url.fragment or url.path:
    raise SystemExit("Informe a origem HTTPS do site, sem caminho.")
if len(KEY)<32 or not PRINTER or PRINTER.startswith("-"):
    raise SystemExit("Chave inválida ou impressora não configurada.")
try:
    # Verifica se a fila existe antes de reservar comandas.
    subprocess.run(["lpstat","-p",PRINTER],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10)
except (OSError,subprocess.SubprocessError):
    raise SystemExit("Impressora CUPS não encontrada. Verifique lpstat -p.")

def api(op, body):
    req=urllib.request.Request(URL+"/api/orders?op="+op,data=json.dumps(body).encode(),headers={"Authorization":"Bearer "+KEY,"Content-Type":"application/json","Accept":"application/json"},method="POST")
    # Impede redirecionamentos que poderiam encaminhar a chave.
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,*args,**kwargs): return None
    with urllib.request.build_opener(NoRedirect).open(req,timeout=20) as response:
        return json.loads(response.read(1024*1024))

def clean(s):
    # Não permite caracteres de controle das observações no dispositivo.
    return "".join(ch if ch.isprintable() or ch=="\n" else " " for ch in str(s or ""))

def brl(cents): return ("R$ %.2f"%(cents/100)).replace(".",",")

def ticket(o):
    lines=[]
    rule="-"*WIDTH
    def add(s):
        for line in clean(s).splitlines() or [""]:
            lines.extend(wrap(line,WIDTH,replace_whitespace=True,drop_whitespace=True) or [""])
    add("BIG LANCHES".center(WIDTH))
    add(("COMANDA #%04d"%o["number"]).center(WIDTH))
    try:
        add(datetime.fromisoformat(o["created_at"].replace("Z","+00:00")).astimezone(ZoneInfo("America/Sao_Paulo")).strftime("%d/%m/%Y %H:%M"))
    except Exception: add(o["created_at"])
    add(rule)
    add("Cliente: "+o["customer_name"])
    add("Telefone: "+o["phone"])
    add(o["mode"]+(" — "+o["address"] if o.get("address") else ""))
    add(rule)
    for item in o["items"]:
        add(str(item["quantity"])+"x "+item["name"]+" / "+item["category"])
        if item.get("ingredients"): add("Adicionais: "+", ".join(item["ingredients"]))
        if item.get("pressed"): add("PRENSADO")
        if item.get("notes"): add("Obs.: "+item["notes"])
        add(brl(item["line_total"]))
        add("")
    add(rule)
    add("SUBTOTAL: "+brl(o["subtotal"]))
    if o.get("delivery_fee",0): add("ENTREGA: "+brl(o["delivery_fee"]))
    add("TOTAL: "+brl(o.get("total",o["subtotal"])))
    add("Pagamento: "+o["payment"])
    if o["payment"]=="Pix": add("PIX CONFIRMADO" if o.get("pix_paid_at") else "PIX A CONFERIR")
    if o["payment"]=="Dinheiro":
        if o.get("cash_given") is not None:
            add("TROCO PARA: "+brl(o["cash_given"]))
            add("DEVOLVER: "+brl(o["cash_given"]-o.get("total",o["subtotal"])))
        else: add("SEM TROCO SOLICITADO")
    if o.get("notes"): add("OBS.: "+o["notes"])
    return "\n".join(lines)+"\n\n\n"

print("Agente conectado à fila local. Aguardando comandas confirmadas. Ctrl+C para parar.")
while True:
    try:
        job=api("claim-print",{}).get("job")
        if not job:
            time.sleep(6)
            continue
        print("Comanda #%s reservada."%job["number"],flush=True)
        result="printed"
        try:
            # Passa a comanda via stdin, nunca como argumento de shell.
            subprocess.run(["lp","-d",PRINTER,"-t","Big Lanches #%s"%job["number"]],input=ticket(job).encode("utf-8"),check=True,timeout=30)
        except (subprocess.SubprocessError,OSError):
            result="error"
        # Se a resposta cair, repetimos apenas o ACK; jamais reapresentamos a impressão.
        while True:
            try:
                api("ack-print",{"id":job["id"],"token":job["print_token"],"result":result})
                print("Comanda #%s: %s"%(job["number"],"aceita pelo CUPS" if result=="printed" else "falha; verificar no painel"),flush=True)
                break
            except urllib.error.HTTPError as e:
                if e.code in (401,409):
                    raise SystemExit("A reserva não está mais disponível. Confira a impressão no painel antes de reiniciar.")
                time.sleep(10)
            except (OSError,ValueError): time.sleep(10)
    except KeyboardInterrupt:
        print("\nAgente encerrado. Confira comandas reservadas antes de reenviar.")
        break
    except urllib.error.HTTPError as e:
        if e.code==401: raise SystemExit("Chave do agente inválida. Confira PRINT_AGENT_KEY na Vercel.")
        print("Sistema indisponível. Tentando novamente.",flush=True)
        time.sleep(12)
    except (OSError,ValueError):
        print("Conexão indisponível. Tentando novamente.",flush=True)
        time.sleep(12)
