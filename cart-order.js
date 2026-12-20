(function (root) {
"use strict";
const ORIGIN_POSTAL_CODE="36574130";
function summarizeDecantDemand(items){
 const grouped=new Map();
 (Array.isArray(items)?items:[]).forEach(function(item){
  if(!item||item.category!=="Decant")return;
  const key=String(item.id||item.name||"").trim().toLocaleLowerCase("pt-BR"),qty=Number(item.qty),ml=Number(item.ml);
  if(!key||!Number.isFinite(qty)||qty<=0||!Number.isFinite(ml)||ml<=0)return;
  if(!grouped.has(key))grouped.set(key,{id:String(item.id||""),name:String(item.name||"Fragrância"),brand:String(item.brand||""),totalMl:0,units:0});
  const g=grouped.get(key);g.totalMl+=ml*qty;g.units+=qty;
 });
 return Array.from(grouped.values()).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
}
function normalizePostalCode(v){return String(v==null?"":v).split("").filter(c=>c>="0"&&c<="9").join("");}
function normalizeAddressText(v){return String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();}
async function lookupPostalCode(rawValue,fetcher){
 const digits=normalizePostalCode(rawValue);
 if(digits.length!==8)throw new Error("Informe um CEP com 8 números.");
 const request=typeof fetcher==="function"?fetcher:root.fetch&&root.fetch.bind(root);
 if(typeof request!=="function")throw new Error("A consulta de CEP não está disponível neste navegador.");
 let response;
 try{response=await request("https://viacep.com.br/ws/"+digits+"/json/",{method:"GET",headers:{Accept:"application/json"}});}
 catch(e){throw new Error("Não foi possível consultar o CEP. Verifique a conexão e tente novamente.");}
 if(!response||!response.ok)throw new Error("O serviço de CEP está indisponível no momento. Tente novamente.");
 let data;
 try{data=await response.json();}catch(e){throw new Error("O serviço de CEP retornou uma resposta inválida.");}
 if(!data||data.erro===true)throw new Error("CEP não encontrado. Confira os números informados.");
 const city=String(data.localidade||"").trim(),state=String(data.uf||"").trim().toUpperCase();
 if(!city||!/^[A-Z]{2}$/.test(state))throw new Error("O CEP não retornou uma cidade e um estado válidos.");
 return {validLookup:true,postalCode:digits.slice(0,5)+"-"+digits.slice(5),street:String(data.logradouro||"").trim(),neighborhood:String(data.bairro||"").trim(),city,state,type:normalizeAddressText(city)==="vicosa"&&state==="MG"?"local":"carrier"};
}
function validateDelivery(address,rawNumber,rawComplement){
 if(!address||address.validLookup!==true)return {valid:false,error:"Consulte um CEP válido antes de continuar."};
 const digits=normalizePostalCode(address.postalCode);
 if(digits.length!==8||!address.city||!/^[A-Z]{2}$/.test(String(address.state||"")))return {valid:false,error:"O endereço consultado está incompleto. Consulte o CEP novamente."};
 const number=String(rawNumber==null?"":rawNumber).trim(),complement=String(rawComplement==null?"":rawComplement).trim();
 if(!number)return {valid:false,error:"Informe o número do endereço."};
 if(number.length>20||/[\r\n]/.test(number))return {valid:false,error:"Informe um número válido, com até 20 caracteres."};
 if(complement.length>80||/[\r\n]/.test(complement))return {valid:false,error:"O complemento deve ter até 80 caracteres."};
 const local=normalizeAddressText(address.city)==="vicosa"&&String(address.state).toUpperCase()==="MG";
 return {valid:true,type:local?"local":"carrier",label:local?"Entrega local":"Envio para outra cidade",postalCode:digits.slice(0,5)+"-"+digits.slice(5),street:String(address.street||"").trim(),neighborhood:String(address.neighborhood||"").trim(),number,complement,city:String(address.city).trim(),state:String(address.state).toUpperCase()};
}
function buildOrderMessage(items,delivery,formatMoney){
 const rows=Array.isArray(items)?items:[],money=typeof formatMoney==="function"?formatMoney:v=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v);
 const decantSubtotal=rows.reduce((s,i)=>{const q=Number(i&&i.qty)||0;return s+(i&&i.category==="Decant"&&typeof i.price==="number"&&Number.isFinite(i.price)?i.price*q:0);},0);
 const knownSubtotal=rows.reduce((s,i)=>{const q=Number(i&&i.qty)||0;return s+(i&&typeof i.price==="number"&&Number.isFinite(i.price)?i.price*q:0);},0),discount=decantSubtotal>=80?decantSubtotal*.1:0;
 const lines=rows.map(i=>{const q=Number(i&&i.qty)||0,p=i&&typeof i.price==="number"&&Number.isFinite(i.price)?money(i.price*q):"preço a confirmar";return "• "+String(i&&i.name||"Produto")+" — "+String(i&&i.ml||"—")+" ml ×"+q+" — "+p;});
 const demand=summarizeDecantDemand(rows).map(g=>"• "+g.name+": "+g.totalMl+" ml solicitados em "+g.units+" unidade(s)");
 const address=[];
 if(delivery&&delivery.valid){
  address.push("Modalidade: "+delivery.label,"CEP de destino: "+delivery.postalCode);
  if(delivery.street)address.push("Logradouro: "+delivery.street);
  address.push("Número: "+delivery.number);
  if(delivery.complement)address.push("Complemento: "+delivery.complement);
  if(delivery.neighborhood)address.push("Bairro: "+delivery.neighborhood);
  address.push("Cidade/UF: "+delivery.city+"/"+delivery.state);
 }else address.push("Destino: não informado");
 const shipping=delivery&&delivery.valid&&delivery.type==="local"?"Entrega local em Viçosa: taxa e prazo aguardam configuração e confirmação.":delivery&&delivery.valid?"Frete de transportadora: cotação pendente do cadastro de peso e dimensões reais dos produtos embalados.":"Frete e prazo: não cotados; não incluídos no total.";
 return ["Gostaria de enviar este pedido para conferência:","",lines.join("\n"),demand.length?"":null,demand.length?"Volume solicitado por fragrância:":null,demand.length?demand.join("\n"):null,"","Dados de entrega:",address.join("\n"),shipping,"Origem de envio cadastrada: 36574-130 — Viçosa/MG","","Subtotal dos produtos com preço conhecido: "+money(knownSubtotal),"Desconto nos decants: "+(discount>0?"−"+money(discount):"não aplicado"),"Total dos produtos, sem frete: "+money(knownSubtotal-discount),"O frete não está incluído no total. O pagamento só deve ser solicitado depois da confirmação do custo e do prazo."].filter(x=>x!==null).join("\n");
}
root.SANTINO_ORDER_HELPERS=Object.freeze({ORIGIN_POSTAL_CODE,summarizeDecantDemand,normalizePostalCode,lookupPostalCode,validateDelivery,buildOrderMessage});
})(window);
