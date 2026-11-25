

class ZipBuilder {
  constructor(){ this.entries=[] }
  file(name, content){ this.entries.push({name, content:String(content)}) }
  async generateAsync(){
    const encoder=new TextEncoder(), localParts=[], centralParts=[]
    let offset=0
    const crc32=(bytes)=>{ let crc=0xffffffff; for(const byte of bytes){ crc^=byte; for(let k=0;k<8;k++) crc=(crc>>>1)^((crc&1)?0xedb88320:0) } return (crc^0xffffffff)>>>0 }
    const u16=n=>new Uint8Array([n&255,(n>>>8)&255])
    const u32=n=>new Uint8Array([n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255])
    const join=parts=>{ const size=parts.reduce((a,b)=>a+b.length,0), out=new Uint8Array(size); let pos=0; for(const part of parts){out.set(part,pos);pos+=part.length} return out }
    for(const entry of this.entries){
      const name=encoder.encode(entry.name), data=encoder.encode(entry.content), crc=crc32(data)
      const local=join([u32(0x04034b50),u16(20),u16(0x0800),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),name,data])
      localParts.push(local)
      const central=join([u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(offset),name])
      centralParts.push(central); offset+=local.length
    }
    const central=join(centralParts), locals=join(localParts), end=join([u32(0x06054b50),u16(0),u16(0),u16(this.entries.length),u16(this.entries.length),u32(central.length),u32(locals.length),u16(0)])
    return new Blob([locals,central,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
  }
}

const xmlEscape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
const colName = n => { let s=''; while(n){ const r=(n-1)%26; s=String.fromCharCode(65+r)+s; n=Math.floor((n-1)/26) } return s }
const cellXml = (value, row, col, style=0) => {
  const ref=`${colName(col)}${row}`
  if(typeof value==='number' && Number.isFinite(value)) return `<c r="${ref}" s="${style}"><v>${value}</v></c>`
  return `<c r="${ref}" t="inlineStr" s="${style}"><is><t>${xmlEscape(value)}</t></is></c>`
}
function chartXml({title,categories,values,barDir='col',sheetName,categoryCol,valueCol,firstDataRow}) {
  const lastRow=firstDataRow+values.length-1
  const catFormula=`'${sheetName.replaceAll("'","''")}'!$${categoryCol}$${firstDataRow}:$${categoryCol}$${lastRow}`
  const valFormula=`'${sheetName.replaceAll("'","''")}'!$${valueCol}$${firstDataRow}:$${valueCol}$${lastRow}`
  const color=barDir==='bar'?'4B1688':'4B1688'
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:date1904 val="0"/><c:lang val="zh-TW"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr b="1" sz="1400"/></a:pPr><a:r><a:rPr lang="zh-TW"/><a:t>${xmlEscape(title)}</a:t></a:r><a:endParaRPr lang="zh-TW"/></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/><c:barChart><c:barDir val="${barDir}"/><c:grouping val="clustered"/><c:varyColors val="0"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>充電開始次數</c:v></c:tx><c:spPr><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr><c:cat><c:strRef><c:f>${xmlEscape(catFormula)}</c:f><c:strCache><c:ptCount val="${categories.length}"/>${categories.map((x,i)=>`<c:pt idx="${i}"><c:v>${xmlEscape(x)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef></c:cat><c:val><c:numRef><c:f>${xmlEscape(valFormula)}</c:f><c:numCache><c:formatCode>0</c:formatCode><c:ptCount val="${values.length}"/>${values.map((x,i)=>`<c:pt idx="${i}"><c:v>${Number(x)||0}</c:v></c:pt>`).join('')}</c:numCache></c:numRef></c:val><c:dLbls><c:showVal val="1"/><c:showLegendKey val="0"/><c:showCatName val="0"/></c:dLbls></c:ser><c:gapWidth val="55"/><c:overlap val="0"/><c:axId val="48650112"/><c:axId val="48672768"/></c:barChart><c:catAx><c:axId val="48650112"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${barDir==='bar'?'l':'b'}"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="48672768"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx><c:valAx><c:axId val="48672768"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${barDir==='bar'?'b':'l'}"/><c:majorGridlines><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="E7E2EE"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="48650112"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx></c:plotArea><c:legend><c:legendPos val="b"/><c:layout/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="zero"/></c:chart><c:printSettings><c:headerFooter/><c:pageMargins b="0.75" l="0.7" r="0.7" t="0.75" header="0.3" footer="0.3"/><c:pageSetup/></c:printSettings></c:chartSpace>`
}

export async function downloadReportWorkbook(sheets, fileName, exportText='') {
  const zip = new ZipBuilder()
  const chartParts=[]
  const drawingSheets=[]
  const sheetEntries=[]
  let chartIndex=1
  sheets.forEach((sheet, sheetIndex) => {
    const sheetNo=sheetIndex+1
    const rows=[]
    rows.push([sheet.title || sheet.name])
    rows.push([sheet.subtitle || ''])
    rows.push([exportText])
    const chartAnchors=[]
    let rowCursor=4
    const cols=[]
    for(const table of (sheet.tables||[])) {
      rows.push([table.title || '統計資料']); rowCursor++
      const headerRow=rowCursor
      rows.push(table.headers); rowCursor++
      const firstDataRow=rowCursor
      for(const record of table.rows||[]){ rows.push(record); rowCursor++ }
      const lastDataRow=rowCursor-1
      if(table.totalLabel){ rows.push([table.totalLabel,table.totalValue]); rowCursor++ }
      if(table.chart && table.chart.values.length){
        const categoryCol=colName(1), valueCol=colName(2)
        const chartName=`chart${chartIndex}.xml`
        chartParts.push({name:chartName,xml:chartXml({...table.chart,sheetName:sheet.name,categoryCol,valueCol,firstDataRow})})
        chartAnchors.push({rId:`rId${chartAnchors.length+1}`,fromRow:Math.max(0,rowCursor-1),fromCol:3,chartNo:chartIndex})
        chartIndex++
      }
      rows.push([]); rowCursor++
    }
    const maxCols=Math.max(2,...rows.map(r=>r.length))
    const sheetData=rows.map((r,ri)=>`<row r="${ri+1}">${r.map((v,ci)=>cellXml(v,ri+1,ci+1,ri===0?1:ri===3?2:0)).join('')}</row>`).join('')
    const colsXml=`<cols><col min="1" max="1" width="28" customWidth="1"/><col min="2" max="2" width="20" customWidth="1"/><col min="3" max="12" width="14" customWidth="1"/></cols>`
    const drawingXml=chartAnchors.length?`<drawing r:id="rId1"/>`:''
    zip.file(`xl/worksheets/sheet${sheetNo}.xml`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews><sheetFormatPr defaultRowHeight="20"/>${colsXml}<sheetData>${sheetData}</sheetData><pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>${drawingXml}</worksheet>`)
    if(chartAnchors.length){
      const drawingNo=sheetNo
      drawingSheets.push(drawingNo)
      const anchors=chartAnchors.map(a=>`<xdr:twoCellAnchor><xdr:from><xdr:col>${a.fromCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${a.fromRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${a.fromCol+7}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${a.fromRow+17}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${a.chartNo}" name="Chart ${a.chartNo}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${a.chartNo}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`).join('')
      zip.file(`xl/drawings/drawing${drawingNo}.xml`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${anchors}</xdr:wsDr>`)
      zip.file(`xl/worksheets/_rels/sheet${sheetNo}.xml.rels`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${drawingNo}.xml"/></Relationships>`)
      zip.file(`xl/drawings/_rels/drawing${drawingNo}.xml.rels`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${chartAnchors.map(a=>`<Relationship Id="rId${a.chartNo}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${a.chartNo}.xml"/>`).join('')}</Relationships>`)
    }
    sheetEntries.push({name:sheet.name,sheetNo})
  })
  chartParts.forEach(c=>zip.file(`xl/charts/${c.name}`,c.xml))
  zip.file('[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheetEntries.map(s=>`<Override PartName="/xl/worksheets/sheet${s.sheetNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}${drawingSheets.map(n=>`<Override PartName="/xl/drawings/drawing${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join('')}${chartParts.map(c=>`<Override PartName="/xl/charts/${c.name}" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`).join('')}</Types>`)
  zip.file('_rels/.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`)
  zip.file('xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheetEntries.map((s,i)=>`<sheet name="${xmlEscape(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets><calcPr calcId="191029"/></workbook>`)
  zip.file('xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheetEntries.map((s,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${s.sheetNo}.xml"/>`).join('')}<Relationship Id="rId${sheetEntries.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`)
  zip.file('xl/styles.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Microsoft JhengHei"/></font><font><b/><sz val="16"/><color rgb="FF4B1688"/><name val="Microsoft JhengHei"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDE6F7"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="1" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="1" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`)
  const blob=await zip.generateAsync()
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=fileName;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)
}


export async function downloadTableWorkbook(rows, fileName, sheetName='資料', options={}) {
  const zip = new ZipBuilder()
  const sheetRows = rows.map((row, ri) => `<row r="${ri+1}">${row.map((value, ci) => cellXml(value, ri+1, ci+1, ri===0 ? 1 : 0)).join('')}</row>`).join('')
  const lastCol = colName(Math.max(1, ...rows.map(row => row.length)))
  const lastRow = Math.max(1, rows.length)
  const validation = options.statusDropdown
    ? `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorTitle="狀態不正確" error="請從下拉選單選擇卡片狀態。" promptTitle="卡片狀態" prompt="請選擇卡片狀態。" sqref="${xmlEscape(options.statusRange || 'F2:F101')}"><formula1>"${xmlEscape((options.statusOptions || []).join(','))}"</formula1></dataValidation></dataValidations>`
    : ''
  const autoFilter = options.autoFilter === false ? '' : `<autoFilter ref="A1:${lastCol}${lastRow}"/>`
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`)
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`)
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="${xmlEscape(sheetName)}" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029"/></workbook>`)
  zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`)
  zip.file('xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Microsoft JhengHei"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft JhengHei"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4B1688"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`)
  zip.file('xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="20"/><sheetData>${sheetRows}</sheetData>${autoFilter}${validation}<pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/></worksheet>`)
  const blob = await zip.generateAsync()
  const url = URL.createObjectURL(blob), a = document.createElement('a')
  a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
