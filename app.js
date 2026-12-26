const $ = selector => document.querySelector(selector)
const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: 0 })
const price = kopecks => rubles.format(kopecks / 100)

function element(tag, text, className = '') {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

const steps = ['Заявка', 'Подбор', 'Сборка', 'Отгрузка']
const scenarios = [
  { step: 0, count: 0, title: 'Заявка принята', hint: 'Проверим наличие у поставщиков. От вас пока ничего не требуется.' },
  { step: 1, count: 3, title: 'Подбираем товары', hint: 'Уточняем цены и сроки. Дождитесь счёта.' },
  { step: 1, invoice: true, title: 'Счёт готов на 9 позиций', hint: 'Проверьте товары и цены. Тройник DN160/110 в счёт не вошёл. После подбора итог заявки может вырасти.' },
  { step: 2, invoice: true, paid: true, title: 'Собираем первую партию', hint: 'Получили оплату за 9 позиций. Дождитесь отгрузки. Тройник предложим отдельно.' },
  { step: 3, invoice: true, paid: true, title: 'Отгрузили 9 позиций', hint: 'При получении сверьте товары со счётом. По тройнику ещё ждём ответа поставщика.' }
]

function row(item, shipped) {
  const tr = document.createElement('tr')
  function cell(text, label) {
    const td = element('td', text)
    td.dataset.label = label
    tr.append(td)
    return td
  }
  const request = cell(item.clientName, 'В заявке')
  request.prepend(element('span', String(item.id).padStart(2, '0')))
  if (item.status === 'pending') {
    cell('', 'Предложение').append(element('b', 'Ждёт подбора', 'pending'))
    cell(item.quantity + ' ' + item.unit, 'Количество')
    cell('Цена и срок уточняются', 'Условия').colSpan = 3
  } else {
    cell(item.supplierName, 'Поставщик').append(element('small', item.supplierSku))
    cell(item.quantity + ' ' + item.unit, 'Количество')
    cell(price(item.unitPriceKopecks), 'Цена')
    cell(price(item.lineTotalKopecks), 'Сумма')
    cell(shipped ? 'Отгружено' : item.shippingEta || 'Уточняется', 'Отгрузка')
  }
  return tr
}

function show(order, state) {
  const items = order.items.map((item, index) =>
    index >= (state.count ?? order.processedCount) ? { ...item, status: 'pending' } : item)
  const matched = items.filter(item => item.status === 'matched')
  const pending = items.filter(item => item.status === 'pending')
  const total = matched.reduce((sum, item) => sum + item.lineTotalKopecks, 0)
  $('ol').replaceChildren(...steps.map((label, index) => {
    const name = index === 1 && state.invoice ? 'Счёт' : label
    const li = element('li', name, index < state.step ? 'done' : '')
    if (index === state.step) li.setAttribute('aria-current', 'step')
    li.prepend(element('i', index < state.step ? '✓' : index + 1))
    return li
  }))
  $('ol').setAttribute('aria-label', state.invoice ? 'Первая партия' : 'Заявка')
  $('#progress').replaceChildren(...items.map(item => element('span', '', item.status)))
  $('#selection').textContent = 'Подобрано ' + matched.length + ' из ' + items.length
  $('#headline').textContent = state.title
  $('#action').textContent = state.hint
  $('#bill').textContent = state.invoice ? 'Счёт № ' + order.invoice.number : 'Счёт ещё не готов'
  $('#payment').textContent = state.paid ? 'Оплачен' : 'Не оплачен'
  $('#payment').hidden = !state.invoice
  $('#payment').className = state.paid ? 'paid' : 'pending'
  $('#amount').textContent = matched.length ? price(total) : 'Ждём цены'
  $('#pdf').hidden = !state.invoice
  $('#pdf').href = order.invoice.filename
  $('#pdf').nextElementSibling.textContent = state.invoice
    ? 'Учебный счёт. Не предназначен для оплаты.'
    : 'Сумма предварительная. PDF появится вместе с предложением.'

  const filters = $('#filters')
  const groups = new Map([['Все', items], ['Подобраны', matched], ['В подборе', pending]])
  function selectGroup(label) {
    for (const button of filters.children) {
      button.setAttribute('aria-pressed', button.dataset.group === label)
    }
    const rows = groups.get(label)
    $('tbody').replaceChildren(...rows.map(item => row(item, state.step === 3)))
    $('footer').textContent = rows === pending || !matched.length
      ? 'Позиции без цены в итог не входят'
      : 'Итого по подобранным позициям (' + matched.length + ')   ' + price(total)
  }

  filters.replaceChildren()
  for (const [label, rows] of groups) {
    const button = element('button', label + ' ' + rows.length)
    button.dataset.group = label
    button.disabled = !rows.length
    button.onclick = () => selectGroup(label)
    filters.append(button)
  }
  $('#remaining').textContent = 'В подборе ' + pending.length + ' →'
  $('#remaining').hidden = !pending.length
  $('#remaining').onclick = () => {
    selectGroup('В подборе')
    filters.lastElementChild.focus({ preventScroll: true })
    $('article').scrollIntoView()
  }
  selectGroup('Все')
}

async function start() {
  const response = await fetch('./order.json')
  if (!response.ok) throw Error('Order unavailable')
  const order = await response.json()
  document.title = 'Заявка №' + order.number + ' | Гектор'
  $('h1').textContent = 'Заявка №' + order.number
  $('summary').textContent = order.payer.name + ' · Реквизиты'
  for (const [key, label] of Object.entries({inn:'ИНН', kpp:'КПП', address:'Адрес', email:'Почта'})) {
    $('dl').append(element('dt', label), element('dd', order.payer[key]))
  }
  const demo = $('#demo')
  const render = () => show(order, scenarios[demo.selectedIndex])
  demo.addEventListener('change', render)
  render()
  $('main').hidden = false
  $('#loading').remove()
}
start().catch(() => {
  $('#loading').textContent = 'Не удалось загрузить заявку. Проверьте соединение и обновите страницу.'
})
