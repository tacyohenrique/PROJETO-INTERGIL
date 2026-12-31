const Hall = require('../models/hall.model');
const path = require('node:path');
const { removerSeSemReferencia, serializarComImagem } = require('../edicao/auditoria-imagens');
const pastaUploads = path.join(__dirname, '../../uploads');

exports.getHall = async (req, res) => {
    try {
        const hall = await Hall.find().sort({ ano: -1 });
        res.json(hall);
    } catch (error) {
        res.status(500).json({ message: "Erro ao buscar Hall." });
    }
};

exports.createEntry = async (req, res) => {
    try {
        const { ano, turma, pontos, instagram } = req.body;

        if (!req.file) {
            return res.status(400).json({ message: "A imagem é obrigatória!" });
        }

        // === AQUI MUDOU ===
        // Salva no banco como '/arquivos/...' para o frontend ler
        const logo_path = `/arquivos/${req.file.filename}`;

        const novo = await Hall.create({
            ano,
            turma,
            pontos,
            instagram,
            logo_path
        });

        res.status(201).json(novo);
    } catch (error) {
        console.error("Erro Hall:", error);
        res.status(500).json({ message: "Erro ao salvar." });
    }
};

exports.deleteEntry = async (req, res) => {
    try {
        const item = await Hall.findById(req.params.id);
        if (!item) return res.status(404).json({ message: "Não encontrado." });

        await serializarComImagem(async () => {
          await Hall.findByIdAndDelete(req.params.id);
          await removerSeSemReferencia(item.logo_path, { diretorio: pastaUploads, dentroDaSecao: true })
            .catch(erro => console.error('Não foi possível limpar a imagem do Hall:', erro.message));
        });
        res.json({ message: "Deletado com sucesso." });
    } catch (error) {
        res.status(500).json({ message: "Erro ao deletar." });
    }
};
