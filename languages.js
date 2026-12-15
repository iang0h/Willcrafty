// Translate only known chrome. User data, the legal document and submitted values stay untouched.
const dictionary = new Map(`
How it works|Cara penggunaan|使用说明
Pricing|Harga|价格
FAQ|Soalan lazim|常见问题
Ask a question|Tanya kami|提问
Resume draft|Buka draf|继续起草
My will|Wasiat saya|我的遗嘱
Not yet saved|Belum disimpan|尚未保存
Save draft|Simpan draf|保存草稿
Unsaved edits|Perubahan belum disimpan|更改尚未保存
Saved · encrypted|Disimpan dan disulitkan|已加密保存
Saving…|Sedang menyimpan…|正在保存…
Autosave on · encrypted|Simpan automatik aktif · disulitkan|已开启加密自动保存
Autosaved · encrypted|Disimpan secara automatik · disulitkan|已自动加密保存
Personal|Diri|个人资料
Executor|Wasi|遗嘱执行人
Beneficiaries|Benefisiari|受益人
Assets|Harta|资产
Wishes|Hasrat|心愿
Review|Semakan|核对
Before you start|Sebelum bermula|开始之前
Have your executor, beneficiaries, rough asset list, and signing jurisdiction ready.|Sediakan maklumat wasi, benefisiari, senarai harta dan bidang kuasa yang berkenaan.|准备好执行人、受益人、资产清单和适用法域的资料。
Your details|Maklumat diri|个人资料
Full legal name|Nama penuh seperti dalam dokumen pengenalan|法定全名
Date of birth|Tarikh lahir|出生日期
Current address|Alamat semasa|现住址
Jurisdiction for your will|Bidang kuasa bagi wasiat anda|遗嘱适用法域
Choose a jurisdiction|Pilih bidang kuasa|请选择法域
Singapore|Singapura|新加坡
Malaysia|Malaysia|马来西亚
United States|Amerika Syarikat|美国
United Kingdom|United Kingdom|英国
Australia|Australia|澳大利亚
Canada|Kanada|加拿大
Other jurisdiction|Bidang kuasa lain|其他法域
Who will carry out your wishes?|Siapakah yang akan melaksanakan wasiat anda?|谁来执行您的遗嘱？
Executor full name|Nama penuh wasi|执行人全名
Relationship|Hubungan dengan anda|与您的关系
Who will inherit?|Siapakah waris atau penerima harta anda?|谁将继承您的遗产？
Add beneficiary|Tambah benefisiari|添加受益人
These shares apply to what remains after specific gifts. Add everyone first, then split the estate or enter your own percentages.|Bahagian ini terpakai pada baki harta selepas pemberian khusus. Tambah semua benefisiari dahulu, kemudian bahagikan sama rata atau masukkan peratusan sendiri.|此比例适用于分配指定赠与后的剩余遗产。先添加所有受益人，再选择平分或输入百分比。
Split equally|Bahagi sama rata|平均分配
100% allocated|100% telah diagihkan|已分配 100%
Check your percentages|Semak peratusan|请核对百分比
Specific gifts|Pemberian khusus|指定赠与
Add asset|Tambah harta|添加资产
Optional. These gifts come before the percentage split of your remaining estate.|Tidak wajib. Pemberian ini didahulukan sebelum baki harta dibahagikan mengikut peratusan.|选填。先分配这些赠与，再按比例分配剩余遗产。
Guardians and wishes|Penjaga dan hasrat|监护人与心愿
Add guardian|Tambah penjaga|添加监护人
Optional. If you have children, consider who could care for them. Confirm that they’re willing and check local rules.|Tidak wajib. Jika anda mempunyai anak, fikirkan siapa yang boleh menjaga mereka. Dapatkan persetujuan penjaga dan semak peraturan tempatan.|选填。如果您有孩子，请考虑由谁照顾他们，先征得对方同意并确认当地规定。
Personal wishes|Hasrat peribadi|个人心愿
Review your draft|Semak draf anda|核对草稿
Print / Save PDF|Cetak / Simpan PDF|打印或保存为 PDF
Download Word|Muat turun Word|下载 Word
Download text|Muat turun teks|下载文本
Beneficiary notifications|Pemberitahuan kepada benefisiari|通知受益人
Prepare acknowledgement emails for beneficiaries. WillCrafty opens your mail client and does not send messages itself.|Sediakan e-mel pengesahan untuk benefisiari. WillCrafty membuka aplikasi e-mel anda. Anda sendiri yang menghantar e-mel tersebut.|为受益人准备确认邮件。WillCrafty 只会打开邮件应用，不会自动发送。
Back|Kembali|上一步
Continue|Teruskan|继续
Write a will|Wasiat untuk|为您
for the ones|insan yang|爱的人
you|anda|写一份
love.|sayangi.|遗嘱。
Decide who gets what, name someone you trust and download your first draft for free.|Tentukan bahagian setiap penerima, lantik wasi yang anda percayai dan muat turun draf pertama secara percuma.|决定如何分配遗产，指定可信赖的执行人，免费下载第一份遗嘱草稿。
Start my will|Tulis wasiat|开始起草
Start my will →|Tulis wasiat →|开始起草 →
Sample draft|Contoh draf|示例
Alex’s share|Bahagian Alex|Alex 的份额
Choose your executor|Pilih wasi|选择执行人
Who would you trust to carry out your wishes? Ask them first. You’ll need their full name and relationship to you.|Siapakah yang anda percayai untuk melaksanakan wasiat anda? Minta persetujuannya dahulu. Anda perlu menyatakan nama penuh dan hubungannya dengan anda.|您信任谁来执行遗嘱？请先征得对方同意，准备好对方的全名以及与您的关系。
Leave gifts and divide the rest|Tentukan pemberian dan bahagikan baki harta|指定赠与并分配剩余遗产
You can leave a specific gift, like a watch, to one person. Then split what remains among your beneficiaries. Their shares should add up to 100%.|Anda boleh memberikan barang tertentu seperti jam tangan kepada seseorang. Kemudian, bahagikan baki harta kepada benefisiari. Jumlah bahagian mestilah 100%.|您可以把手表等特定物品留给某个人，再将剩余遗产分配给各受益人。分配比例之和应为 100%。
Review, print and sign|Semak, cetak dan tandatangani|核对、打印并签署
Read your draft carefully. Check the signing and witness rules where you live, then keep the signed original somewhere your executor can find it.|Baca draf dengan teliti. Semak syarat tempatan bagi tandatangan dan saksi. Simpan dokumen asal yang telah ditandatangani di tempat yang diketahui oleh wasi.|仔细阅读草稿并核对当地签署和见证要求。将签署后的原件存放在执行人能找到的地方。
Is my will legally binding?|Adakah wasiat saya sah di sisi undang-undang?|我的遗嘱具有法律效力吗？
Downloading a draft alone doesn’t make it legally binding. Local law determines who can make a will and how to sign and witness it. Consult a qualified local lawyer if you’re unsure.|Memuat turun draf sahaja tidak menjadikannya sah di sisi undang-undang. Undang-undang tempatan menentukan kelayakan pewasiat serta syarat tandatangan dan saksi. Jika ragu-ragu, rujuk peguam tempatan yang bertauliah.|仅下载草稿并不会使遗嘱具有法律效力。立遗嘱资格及签署和见证要求取决于当地法律。如有疑问，请咨询当地合资格律师。
Can I come back later?|Bolehkah saya sambung kemudian?|可以稍后继续吗？
Choose Save draft and set a passphrase. Enable encrypted autosave for this tab or save again after changes. Resume draft opens your browser copy or an encrypted backup on another device. We can’t recover a forgotten passphrase.|Pilih Simpan draf dan tetapkan frasa laluan. Aktifkan simpanan automatik yang disulitkan untuk tab ini atau simpan selepas setiap perubahan. Pilih Buka draf untuk menggunakan salinan dalam pelayar atau salinan sandaran pada peranti lain. Kami tidak dapat memulihkan frasa laluan yang terlupa.|选择保存草稿并设置口令。可在此标签页开启加密自动保存，也可以在修改后手动保存。选择继续起草即可打开浏览器副本或其他设备上的加密备份。口令遗失后无法找回。
Where is my information kept?|Di manakah maklumat saya disimpan?|我的资料保存在哪里？
Your draft stays in your browser. PDF, Word and text exports are unencrypted. Keep them private. Questions sent to the AI helper and payment details go to separate services.|Draf kekal dalam pelayar anda. Fail PDF, Word dan teks tidak disulitkan. Simpan fail tersebut dengan selamat. Soalan kepada pembantu AI dan butiran bayaran dihantar kepada perkhidmatan berasingan.|草稿保存在浏览器中。导出的 PDF、Word 和文本文件未经加密，请妥善保管。AI 问题和支付信息分别发送至不同的服务。
Do I need to pay?|Adakah saya perlu membayar?|需要付费吗？
No. Drafting, saving and exporting are free. You can buy a signing companion separately.|Tidak. Anda boleh menulis, menyimpan dan mengeksport draf secara percuma. Panduan tandatangan boleh dibeli secara berasingan.|无需付费。起草、保存和导出均免费。签署指南可另行购买。
Watch the walkthrough →|Tonton panduan →|观看演示 →
AI assistant|Pembantu AI|AI 助手
Have a question?|Ada soalan?|有问题吗？
Ask about executors, gifts or signing. Keep names, addresses and financial details out of your question.|Tanya tentang wasi, pemberian atau tandatangan. Jangan sertakan nama, alamat atau butiran kewangan.|可以询问有关执行人、赠与或签署的问题。请勿提供姓名、地址或财务资料。
Your question|Soalan anda|您的问题
Ask AI|Tanya AI|询问 AI
Optional support|Bantuan tambahan|可选服务
What’s included?|Apakah yang disediakan?|包括哪些服务？
Write, save and download your will for free. Choose extra help only if you need it.|Tulis, simpan dan muat turun wasiat secara percuma. Pilih bantuan tambahan jika perlu.|免费起草、保存及下载遗嘱。按需选择额外服务。
Who’s on your list?|Siapakah pilihan anda?|您想把遗产留给谁？
WillCrafty provides self-help drafting tools. For legal advice, consult a qualified lawyer.|WillCrafty membantu anda menyediakan draf sendiri. Untuk nasihat undang-undang, rujuk peguam yang bertauliah.|WillCrafty 提供自助起草工具。如需法律意见，请咨询合资格律师。
Beneficiary|Benefisiari|受益人
Guardian|Penjaga|监护人
Asset|Harta|资产
Step|Langkah|步骤
Remove|Buang|移除
Notification email (optional)|E-mel pemberitahuan (pilihan)|通知邮箱（选填）
Estate share (%)|Bahagian harta (%)|遗产份额（%）
Asset or gift|Harta atau pemberian|资产或赠与
Description|Keterangan|描述
Recipient|Penerima|接收人
Share (%)|Bahagian (%)|份额（%）
Care note|Catatan penjagaan|照护说明
Edit|Sunting|编辑
Fix →|Betulkan →|修正 →
Save your draft|Simpan draf anda|保存草稿
Resume a draft|Buka draf|继续起草
Passphrase|Frasa laluan|口令
Confirm passphrase|Sahkan frasa laluan|确认口令
Save in browser|Simpan dalam pelayar|保存到浏览器
Open draft|Buka draf|打开草稿
Download backup|Muat turun salinan sandaran|下载备份
Delete local copy|Padam salinan setempat|删除本地副本
Encrypted backup|Salinan sandaran yang disulitkan|加密备份
Turn off autosave|Matikan simpanan automatik|关闭自动保存
Start free|Mula secara percuma|免费开始
Get Plus|Dapatkan Plus|购买 Plus
Request review|Mohon semakan|申请审核
Planning tools|Alat perancangan|规划工具
My account|Akaun saya|我的账户
New draft|Draf baharu|新建草稿
Account|Akaun|账户
Privacy|Privasi|隐私
Split between two|Bahagi antara dua orang|分给两人
Planning in Malaysia|Perancangan di Malaysia|马来西亚遗产规划
Where do you live?|Di manakah anda tinggal?|您住在哪里？
Choose a region|Pilih kawasan|选择地区
Peninsular Malaysia|Semenanjung Malaysia|马来西亚半岛
Elsewhere or unsure|Tempat lain atau tidak pasti|其他地区或不确定
Which rules apply to your estate?|Undang-undang manakah yang terpakai pada harta pusaka anda?|您的遗产适用哪些法律？
Choose an option|Pilih satu|请选择
Non-Muslim civil law|Undang-undang sivil bagi bukan Islam|非穆斯林民事法律
Muslim inheritance law|Undang-undang pewarisan Islam|伊斯兰继承法
Customary law, other or unsure|Undang-undang adat, lain-lain atau tidak pasti|习惯法、其他或不确定
Save separate snapshot|Simpan salinan berasingan|另存版本
`.trim().split("\n").map(line => {
  const [en,ms,zh] = line.split("|");
  return [en,{ms,zh}];
}));

export function translate(text, locale) {
  if (locale !== "zh" && locale !== "ms") return text;
  const clean = text.trim();
  const match = /^(Step|Beneficiary|Guardian|Asset) (\d+)$/.exec(clean);
  const value = match ? dictionary.get(match[1])[locale] + " " + match[2] : dictionary.get(clean)?.[locale];
  return value ? text.replace(clean, value) : text;
}

const selectors = [
  ".main-nav a", ".site-header button", ".builder-heading h2", "[data-vault-status]",
  "#create button:not(#overview button)", "#overview b", ".form-step-header span",
  ".form-step-header h3", ".prep-card strong", ".prep-card p", ".form-step>p",
  "#willForm label", "#willForm legend", "#willForm select option", ".repeat-card-header strong",
  ".notify-panel h4", ".notify-panel>p", ".hero-copy h1", ".hero-copy h1>span",
  ".hero-lede", ".hero-actions a", ".doc-title", ".doc-title small", ".shares strong", ".adjust",
  ".guide h2", ".guide h3", ".guide p", ".guide a", ".guide summary", ".agent-copy p",
  ".agent-copy h2", "#agentForm label", "#agentSubmit", ".pricing-heading p", ".pricing-heading h2",
  ".final-cta h2", ".final-cta p", ".final-cta a", "#pricingGrid button", "#vault-title",
  'dialog[aria-labelledby="vault-title"] label', 'dialog[aria-labelledby="vault-title"] button',
  "[data-account]", "[data-tools]", "[data-vault]", "#newDraft"
].join(",");

function setup(select) {
  const originals = new WeakMap();
  const notices = [".hero-copy",".builder-heading"].map(selector => {
    const note = document.createElement("small");
    note.className = "language-notice";
    document.querySelector(selector)?.append(note);
    return note;
  });
  const render = element => {
    if (!element.matches(selectors)) return;
    for (const node of element.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !node.data.trim()) continue;
      if (element.tagName === "OPTION" && !element.hasAttribute("value")) {
        element.value = element.value;
      }
      if (!originals.has(node)) originals.set(node,node.data);
      const value = translate(originals.get(node),select.value);
      if (node.data !== value) node.data = value;
    }
  };
  function update() {
    const lang = select.value;
    document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang;
    document.querySelectorAll(selectors).forEach(render);
    document.querySelectorAll("#willPreview,#printDocument").forEach(node => node.lang = "en");
    notices.forEach(note => {
      note.hidden = lang === "en";
      note.textContent = lang === "ms"
        ? "Draf wasiat, beberapa alat dan mesej kekal dalam bahasa Inggeris."
        : lang === "zh" ? "遗嘱草稿、部分工具和提示仍使用英语。" : "";
    });
    document.querySelectorAll("#overview strong").forEach((label,index) => {
      label.textContent = document.querySelector('[data-step-target="' + index + '"]')?.textContent || label.textContent;
    });
  }
  select.addEventListener("change", update);
  update();
  new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
          if (node.parentElement) render(node.parentElement);
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          render(node);
          node.querySelectorAll(selectors).forEach(render);
        }
      }
    }
  }).observe(document.body, {childList:true,subtree:true});
}
if (typeof document !== "undefined") {
  const select = document.querySelector("#language");
  if (select) setup(select);
}
