const people = ["Parent", "Partner", "Child", "Sibling", "Grandparent", "Grandchild", "Other"];
const groups = {
  family: ["Family", "relative", "Map your relationships here. To leave someone a share, add them in the Beneficiaries step too.",
    {name:"Full name", relationship:people}],
  estate: ["Estate", "item", "Use the value of your ownership share in Malaysian ringgit. Include likely debts, taxes and expenses. This estimate is separate from specific gifts.",
    {name:"Item", category:["Asset","Debt","Expense"], amount:"Value (RM)"}],
  digital: ["Digital assets", "account", "List services and what should happen to each account. Never include passwords, recovery codes, keys or account numbers.",
    {name:"Service", action:["Archive","Close","Memorialise","Transfer if permitted","Other"], notes:"Provider instructions or contact"}],
  pets: ["Pets", "pet", "Ask your chosen caregiver first. Discuss any funding arrangement with a qualified adviser.",
    {name:"Pet’s name", carer:"Preferred caregiver", notes:"Food, medication, vet and routine"}],
  letter: ["Letter", "", "Write a personal letter for loved ones. It stays separate from your will and should not change any gifts."],
  review: ["Reminders", "", "Save a yearly calendar reminder. Also revisit your will after a move, marriage, divorce, birth or death."]
};

export function estimate(items) {
  let assets = 0, costs = 0;
  for (const {amount, category} of items) {
    if (!amount) continue;
    if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(amount)) return null;
    const cents = Math.round(Number(amount)*100);
    if (category === "Asset") assets += cents;
    else costs += cents;
    if (![assets,costs].every(Number.isSafeInteger)) return null;
  }
  return [assets, costs, assets-costs].map(v=>v/100);
}

export function calendar(date, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10) !== date) throw Error("Invalid date");
  return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//WillCrafty//Review//EN",
    "BEGIN:VEVENT","UID:"+crypto.randomUUID()+"@willcrafty",
    "DTSTAMP:"+now.toISOString().replace(/[-:]/g,"").slice(0,15)+"Z",
    "DTSTART;VALUE=DATE:"+date.replaceAll("-",""),"RRULE:FREQ=YEARLY",
    "SUMMARY:Review estate plan","CLASS:PRIVATE","BEGIN:VALARM","TRIGGER:-P1D",
    "ACTION:DISPLAY","DESCRIPTION:Review estate plan","END:VALARM","END:VEVENT",
    "END:VCALENDAR",""].join("\r\n");
}

const string = value => typeof value === "string" ? value : "";
export function plannerData(source) {
  const result = {letter:string(source?.letter), review:string(source?.review)};
  for (const [id, [,,,fields]] of Object.entries(groups)) {
    if (!fields) continue;
    result[id] = (Array.isArray(source?.[id]) ? source[id] : []).map(row =>
      Object.fromEntries(Object.entries(fields).map(([key,title])=>{
        const value = string(row?.[key]);
        return [key,Array.isArray(title) && !title.includes(value) ? title[0] : value];
      })));
  }
  return result;
}

const money = new Intl.NumberFormat("en-MY", {style:"currency", currency:"MYR"});
export function initPlanner({onChange,readWill}) {
  const node = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const button = (text, click, cls="button small") => {
    const el = node("button",text,cls);
    el.type = "button";
    el.onclick = click;
    return el;
  };
  const pane = node("dialog", "", "toolkit");
  pane.setAttribute("aria-label","Planning tools");
  document.body.append(pane);
  const header = node("header");
  header.append(node("h2","My planning tools"),button("Done",()=>pane.close(),"button primary"));
  const nav = node("nav");
  nav.setAttribute("aria-label","Planning sections");
  const area = node("section");
  pane.append(header,nav,area,node("footer","Included when you save your draft. These notes stay outside the will document."));
  let data = plannerData(), current = "family";

  function drawSummary(summary) {
    if (current === "estate") {
      const totals = estimate(data.estate);
      if (!totals) {
        summary.textContent = "Enter positive amounts with up to two decimal places, without commas.";
        return;
      }
      summary.replaceChildren(...totals.map((v,i)=>{
        const item = node("div",["Assets","Debts & costs","Net estimate"][i]);
        item.append(node("strong",money.format(v)));
        return item;
      }));
      if (data.estate.some(r=>r.name && !r.amount)) summary.append(node("small","Blank values count as zero."));
    }
    if (current === "family") {
      const branches = [];
      for (const generation of [["Grandparent"],["Parent"],["Partner","Sibling"],["Child"],["Grandchild"],["Other"]]) {
        const row = node("div");
        if (generation.includes("Partner")) row.append(node("strong",readWill().testator.fullName || "You"));
        for (const relative of data.family) {
          if (!generation.includes(relative.relationship)) continue;
          const person = node("span",relative.name || "Unnamed");
          person.append(node("small",relative.relationship));
          row.append(person);
        }
        if (row.childElementCount) branches.push(row);
      }
      summary.replaceChildren(...branches);
    }
  }

  function render() {
    nav.replaceChildren(...Object.entries(groups).map(([id,[title]])=>{
      const tab = button(title,()=>{current=id;render();nav.querySelector('[aria-pressed=true]').focus();});
      tab.setAttribute("aria-pressed",String(current===id));
      return tab;
    }));
    const [title,item,description,fields] = groups[current];
    area.replaceChildren(node("h3",title),node("p",description));
    const summary = node("div","", "tool-"+current);
    if (["family","estate"].includes(current)) {
      summary.setAttribute("aria-live","polite");
      area.append(summary);
      drawSummary(summary);
    }
    if (fields) {
      data[current].forEach((row,index)=>{
        const card = node("fieldset");
        card.append(node("legend",item+" "+(index+1)));
        for (const [key,desc] of Object.entries(fields)) {
          const choices = Array.isArray(desc);
          const label = node("label",choices ? key : desc);
          const control = node(choices ? "select" : key==="notes" ? "textarea":"input");
          if (choices) desc.forEach(v=>control.add(new Option(v,v)));
          if (key==="amount") control.inputMode = "decimal";
          control.value = row[key];
          control.autocomplete = "off";
          control.oninput = ()=>{row[key]=control.value;drawSummary(summary);onChange();};
          label.append(control);
          card.append(label);
        }
        card.append(button("Remove",()=>{
          if ((row.name || row.notes || row.amount || row.carer) && !confirm("Remove this "+item+"?")) return;
          data[current].splice(index,1);render();onChange();
        },"remove-row"));
        area.append(card);
      });
      const add = button("Add "+item,()=>{
        data[current].push(plannerData({[current]:[{}]})[current][0]);
        render();onChange();
        area.querySelector("fieldset:last-of-type input").focus();
      },"button primary");
      area.append(add);
      if(current==="digital" || current==="pets") area.append(button("Print notes",()=>{
        const notes = data[current].map(row=>Object.entries(row).map(([k,v])=>
          (Array.isArray(fields[k])?k:fields[k])+" – "+v).join("\n")).join("\n\n");
        printNotes(title,notes);
      }));
      return;
    }
    const letter = current === "letter";
    const label = node("label",letter ? "Letter of wishes" : "First review date");
    const input = node(letter ? "textarea":"input");
    if (letter) input.rows = 10;
    else {
      input.type="date";
      const today = new Date();
      today.setMinutes(today.getMinutes()-today.getTimezoneOffset());
      input.min = today.toISOString().slice(0,10);
    }
    input.required=true;
    input.value=data[current];
    input.oninput=()=>{input.setCustomValidity("");data[current]=input.value;onChange();};
    label.append(input);
    area.append(label,button(letter?"Print letter / Save PDF":"Download yearly reminder",()=>{
      if (!letter && input.value.endsWith("-02-29")) input.setCustomValidity("Choose 28 February or 1 March so this repeats every year.");
      if (!input.reportValidity()) return;
      if(letter) return printNotes("Letter of wishes",data.letter);
      const a = node("a");
      a.href = URL.createObjectURL(new Blob([calendar(input.value)],{type:"text/calendar;charset=utf-8"}));
      a.download = "annual-review.ics";a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    },"button primary"));
    if(!letter) area.append(node("p","Import the .ics file into your calendar. It contains the review date and a generic event title. No email is sent."));
  }

  function printNotes(title, text) {
    const article = node("article","","print-document planning-print");
    article.append(node("h2",title),node("p","Personal notes · Separate from my will"),node("p",text));
    document.body.append(article);
    const clean = ()=>article.remove();
    window.addEventListener("afterprint",clean,{once:true});
    window.print();
  }
  return {
    read:()=>plannerData(data),
    restore:source=>{data=plannerData(source); current="family"; if(pane.open) render();},
    open:()=>{render();pane.showModal();pane.scrollTop=0;}
  };
}
